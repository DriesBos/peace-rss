# Deployment

## Branches

- `preview`: day-to-day work. Work on the local `preview` branch and push to `origin/preview`. Pushes here do not deploy.
- `main`: production. Every push deploys to the VPS.
- To release, merge `preview` into `main`, only when the owner explicitly asks.

## GitHub Actions Deploy

This repo includes a production deploy workflow at `.github/workflows/deploy.yml`.

It triggers on:

- pushes to `main`
- manual runs from the GitHub Actions UI

It runs two jobs side by side, and a failure in either stops the deploy:

- Check (`.github/workflows/check.yml`: lint, type check, production build). Check also runs on every push to `preview` and on pull requests.
- Image: builds the frontend Docker image (`linux/amd64`, the VPS is x86_64) and pushes it to GitHub Container Registry as `ghcr.io/driesbos/peace-rss-frontend:<commit sha>` and `:latest`. Layers are cached between runs, so an unchanged `pnpm install` is reused. The image is private.

The deploy job then SSHes into the server, fetches the pushed commit, checks out that exact SHA, pulls that commit's frontend image and restarts the services without building:

```bash
docker pull ghcr.io/driesbos/peace-rss-frontend:<sha>
FRONTEND_IMAGE=ghcr.io/driesbos/peace-rss-frontend:<sha> docker compose -f docker-compose.prod.yml up -d --no-build --remove-orphans
```

The remote commands are implemented in `scripts/deploy.sh`. Building on the VPS took about 15 minutes of a 16-minute deploy (Dec 2026); pulling the prebuilt image takes about a minute.

Run without `FRONTEND_IMAGE` (by hand on the server), `scripts/deploy.sh` still builds the frontend on the VPS as before. Plain `docker compose -f docker-compose.prod.yml up -d` on the server uses `:latest`, the last deployed image.

## Proxy (Caddy)

`infra/proxy/Caddyfile.prod` sets the security headers (HSTS, CSP, nosniff, Referrer-Policy, Permissions-Policy) and zstd/gzip compression. Only Miniflux's media proxy (`/miniflux/proxy/…`) is public; the Miniflux UI and API answer 404 from outside. The app reaches Miniflux internally, so `MINIFLUX_BASE_URL` in the server `.env` must stay `http://miniflux:8080/miniflux`.

## Video lengths (YouTube)

The app looks up video lengths itself after each background sync (`lib/reader/videoLength.ts`, column `reader.entries.media_seconds`), old posts included, and never shows Miniflux's `reading_time` for a video (that is a word count of the description). Vimeo uses its public oEmbed. For YouTube, set `YOUTUBE_API_KEY` in the server `.env` (Google Cloud > YouTube Data API v3 > API key, restricted to that API; about 1 quota unit per 50 videos, free quota is 10,000 a day), then `docker compose -f docker-compose.prod.yml up -d frontend`. Without a key the app reads each video's watch page (15 a minute), which YouTube can block from server addresses; the frontend log then says `Video lengths: 0/15 found`. `YOUTUBE_WATCH_TIME` / Miniflux `FETCH_YOUTUBE_WATCH_TIME` are no longer used.

## Stripe (donations)

Optional; without the keys the support forms say support isn't set up. Set these in the server `.env` (live) and `.env.local` (sandbox):

- `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`: live keys only on the VPS. A restricted live key needs **PaymentIntents write** and **Checkout Sessions write**.

Each Stripe account (sandbox and live) also needs, in the Dashboard:

- Cards, Apple Pay and Google Pay on under Settings > Payment methods. The in-app buttons use only Apple Pay and Google Pay; Stripe's hosted Checkout page shows every method turned on there.
- `komorebi-reader.com` registered under Settings > Payment method domains, or the buttons won't show. Register every hostname that serves `/support`.

The CSP and Permissions-Policy in `infra/proxy/Caddyfile.prod` already allow Stripe.js and the Payment Request API.

## Required GitHub Secrets

Add these repository or environment secrets in GitHub:

- `DEPLOY_HOST`: server hostname or IP
- `DEPLOY_USER`: SSH user
- `DEPLOY_SSH_KEY`: private key content for the deploy user

Optional secrets:

- `DEPLOY_PORT`: SSH port, defaults to `22`
- `DEPLOY_PATH`: repo path on server, defaults to `/opt/peace-rss`
- `DEPLOY_COMPOSE_FILE`: defaults to `docker-compose.prod.yml`
- `DEPLOY_HOST_KEY`: pinned SSH host key entry for `known_hosts`
- `DEPLOY_HEALTHCHECK_URL`: public health endpoint, for example `https://komorebi-reader.com/api/health`

## Server Prerequisites

Before the workflow can succeed, the server needs:

- this repo already cloned at `/opt/peace-rss` or your chosen `DEPLOY_PATH`
- Docker and Docker Compose plugin installed
- a valid production `.env` file in the project root
- the deploy public key added to `~/.ssh/authorized_keys` for `DEPLOY_USER`
- Docker Compose 2.15 or newer (`pull --ignore-buildable`)
- `DEPLOY_USER` logged in to GitHub Container Registry, once, so it can pull the private frontend image. Create a classic GitHub token with only the `read:packages` scope, then on the server run `docker login ghcr.io -u DriesBos` and paste the token as the password. Docker keeps the login in `~/.docker/config.json`. If the token expires, deploys fail at "Pulling frontend image"; log in again with a new token.

## Notes

- The deploy checks out the exact pushed commit, not a floating `git pull`.
- The server checkout will be in detached `HEAD` state after deploy. That is intentional for deterministic releases.
- If you prefer a pinned SSH host key instead of `ssh-keyscan`, set `DEPLOY_HOST_KEY`.

## Database Backups

`scripts/backup.sh` dumps both databases on the server's Postgres into `/opt/peace-rss/backups/`, gzipped, keeping the last 14 of each (`KEEP`):

- `miniflux_<timestamp>.sql.gz`: Miniflux tables and the app's `reader` schema (`POSTGRES_DB`).
- `komorebi_auth_<timestamp>.sql.gz`: Better Auth users, sessions and accounts (`AUTH_POSTGRES_DB`).

Restore one database (stop the frontend first so nothing writes to it):

```bash
gunzip -c backups/komorebi_auth_<timestamp>.sql.gz | docker compose -f docker-compose.prod.yml exec -T postgres psql -U "$POSTGRES_USER" -d komorebi_auth
```

The dump has no `DROP` statements, so restore into an empty database.

### Daily schedule

Root's cron runs the script every day at 03:30 server time (the VPS clock is set to JST), from `/etc/cron.d/peace-rss-backup`, and sends its output to the journal:

```
30 3 * * * root KEEP=14 /opt/peace-rss/scripts/backup.sh 2>&1 | logger -t peace-rss-backup
```

Check the last runs with `journalctl -t peace-rss-backup --since -3d`, and the files with `sudo ls -lh /opt/peace-rss/backups`. The dumps are created mode 600 by root, so read them with `sudo`.

The cron file lives on the server, not in the repo, so deploys leave it alone. The script path stays the same across deploys.

### Off-server copy

Lightsail automatic snapshots are on for the `peace-rss` instance (eu-central-1), daily at 20:00 UTC (05:00 JST), so each snapshot includes that night's dumps. Lightsail keeps the last 7.
