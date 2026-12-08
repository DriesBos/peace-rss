# Development

## Branches
- Work on the local `preview` branch and push to `origin/preview`.
- `main` is release only (every push deploys). Merge `preview` into `main` only when the owner explicitly asks. See `docs/DEPLOYMENT.md`.

## Environment
- Copy `ENV-TEMPLATE.md` to `.env` and fill values.
- Required variables include Better Auth secrets, a Resend key (optional locally), Miniflux config, and Postgres credentials.

## Quick Start (hot reload)
From the repo root:
```bash
pnpm dev
```
This starts `postgres` and `miniflux` in Docker (via
`docker-compose.dev.yml`), then runs `next dev` on the host at
`http://localhost:3000` with hot reload. The script swaps the Docker hostnames in
`.env` for host URLs, so no extra env file is needed.

- `pnpm dev:https`: same, but `https://localhost:3000` with a self-signed cert
  (browsers warn).
- `pnpm dev:services`: start only the Docker services.
- `pnpm dev:down`: stop the Docker services (data stays in the volume).
- `pnpm dev:logs`: tail service logs.
- Miniflux UI: `http://localhost:8080/miniflux/`

Requires Docker (OrbStack) running and a root `.env` (symlink to `.env.local`).
Port 3000 must be free (the script stops if it isn't).
Services keep running after you stop Next.js, so the next `pnpm dev` is quick.

## Test On Your Phone
To open the dev server from a phone on the same Wi-Fi:
1. Find your Mac's LAN IP: `ipconfig getifaddr en0`.
2. In `.env.local` add `DEV_ALLOWED_ORIGINS=<ip>` (Next 16 blocks dev assets for hosts other than localhost) and `BETTER_AUTH_TRUSTED_ORIGINS=http://<ip>:3000` (Better Auth reads it itself; comma-separated, no spaces).
3. Restart `pnpm dev` and open `http://<ip>:3000` on the phone.
4. Sign in on the phone. The magic link points at `localhost:3000` (it's built from `BETTER_AUTH_URL`): change that to `<ip>:3000` before opening it. Without a Resend key the link is printed in the `pnpm dev` terminal.

## Docker (full stack, production build)
```bash
docker compose up -d --build
```

Note: the `frontend` service in `docker-compose.yml` runs a production Next.js build (`pnpm build` during image build, then the standalone Next.js server). That means code/style edits on your host will **not** hot-reload into the running container; you must rebuild the image to see changes.

Stop services:
```bash
docker compose down
```

Tail logs:
```bash
docker compose logs -f frontend
```

## Local URLs
- App: `http://localhost/`
- Miniflux: `http://localhost/miniflux/`

## Common Tasks
- Rebuild frontend only:
```bash
docker compose build frontend
```
- Restart frontend:
```bash
docker compose up -d frontend
```
- Rebuild + restart frontend (after edits):
```bash
docker compose up -d --build frontend
```

## Local Reading Data

The local Miniflux/Postgres services use their own Docker volume. Auth uses a
separate `komorebi_auth` database on the same local Postgres, so logging in with
the same email address as production creates a separate development account.
Without `RESEND_API_KEY`, sign-in links are printed to the Next.js log instead
of emailed.

Feedback (landing footer and Menu > Info) posts to `/api/feedback`, which emails
the message to `FEEDBACK_TO` (default hello@driesbos.com) with Reply-To set to
the sender, and stores nothing. It allows 5 messages an hour per IP and has a
honeypot field. Without `RESEND_API_KEY` the message is logged instead (in
production it answers 503). With a key in `.env.local`, a local test really
sends the email.

To copy subscriptions into local development:

1. While signed in to the live site, download your subscriptions from
   `https://komorebi-reader.com/api/opml/export`.
2. Open `http://localhost/`, sign in, and open the menu's **Settings** tab.
3. In the **Backup** row, tap **Import** and choose the exported `.opml` file.
   Files can be up to 5 MB.
4. Refresh feeds to check for articles after the import finishes.

This imports feed subscriptions and categories. Saved articles and reading
history remain in the source reader. Importing only changes the local reader.
You can also download subscriptions with **Backup > Export** in the same settings.

## Styling Convention
- Style components with Tailwind v4 utility classes in the TSX. Combine conditional classes with `cn()` from `frontend/src/lib/cn.ts`, and use `class-variance-authority` for components with variants (see `Button`).
- The design tokens live in `frontend/src/styles/app.css`, in `@theme`. Use only those: colors `app`, `surface`, `fg`, `fg-muted`, `fg-faint`, `line`, `scrim`; text sizes `title`, `body`, `small`, `micro`, `label`; spacing on a 4px base plus `gutter`, `gutter-story`, `gutter-modal`, `indent`, `indent-story`, `modal-y`, `section`, `page-top`, `page-bottom`. Tailwind's default palette and sizes are switched off.
- Themes and reader preferences swap token values through attributes (`data-theme`, `data-nav-style` and `data-accent` on html; `data-font-family` and `data-type-size` on body), so components need no theme variants. The accent (`--nav-accent`) takes the light value of the chosen pair on light surfaces and the dark value on dark themes and the Dark menu; Night always uses its red.
- Feed article HTML is styled by element in `frontend/src/styles/entry-content.css`.
- Tailwind only generates classes it finds as whole strings in the source. Never build class names with template strings.

## Visual Regression Check
Playwright screenshots guard styling changes. Baselines contain feed content, so they stay local in `frontend/e2e/.local/` (gitignored).
- Run against a production build: `next build` and `next start`, then `VISUAL_BASE_URL=http://localhost:<port> pnpm visual` in `frontend/`.
- `pnpm visual:record` records fresh API fixtures and baselines. It signs in as the local user with the most feeds (or `E2E_USER_ID`) and blocks every write to the API.

## Newsletter Sign-ups
- The sign-in modal has a "Subscribe to newsletter" checkbox in both modes, sign in and sign up (unchecked by default). Existing readers who tick it are confirmed the same way when their link signs them in. When ticked and the sign-in link is sent, the modal posts the email to `POST /api/newsletter` (fire-and-forget; it never blocks sign-in). The route validates and lowercases the address, rate-limits per IP in memory, and upserts into `newsletter_signups`.
- Table `newsletter_signups` (auth database `komorebi_auth`, created by the startup migration in `frontend/src/lib/authMigrate.ts`): `id`, `email` (unique, lowercase), `source` (default `signup`), `created_at`, `confirmed_at`, `unsubscribed_at`. Re-subscribing keeps `created_at` and clears `unsubscribed_at`.
- Confirmation: a Better Auth `databaseHooks.session.create.after` hook in `frontend/src/lib/auth.ts` sets `confirmed_at` (if null) when the address's user signs in via the magic link, so the list holds only real addresses. A failure there is logged and never breaks sign-in.
- Export (confirmed, not unsubscribed, oldest first; CSV `email,created_at,confirmed_at` on stdout), from the repo root:
  - Local: `./scripts/export-newsletter.sh > newsletter.csv`
  - Prod (on the VPS, in `/opt/peace-rss`): `COMPOSE_FILE=docker-compose.prod.yml ./scripts/export-newsletter.sh > newsletter.csv`
