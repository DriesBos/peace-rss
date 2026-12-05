# Architecture

## High-Level Flow
1. Browser requests `http://localhost/`.
2. Caddy routes `/` to the Next.js frontend and `/miniflux/` to Miniflux.
3. Next.js API routes proxy and manage Miniflux data.
4. Miniflux reads/writes feeds in Postgres.

## Auth Flow
- Better Auth runs inside the Next.js app (`/api/auth/*`, config in `frontend/src/lib/auth.ts`) with its tables in a separate `komorebi_auth` database on the same Postgres. The app creates the database and tables on startup (`instrumentation.ts`).
- Sign-in is by email link only (Better Auth `magicLink` plugin): one email field signs up new users and signs in existing ones. There are no passwords. The emailed link opens `/?mode=magic&token=...`, and the landing page verifies the token from the browser so mail scanners that pre-open links cannot use it up. Links expire after 15 minutes and work once. The email field also accepts a pasted sign-in link and signs in with it; this is how the iOS home-screen app signs in, because the emailed link opens in Safari, which does not share the app's cookies.
- Sessions last 90 days and slide forward with use.
- API routes call `requireMinifluxToken()` (`frontend/src/lib/minifluxAuth.ts`), which reads the session and the user's encrypted Miniflux token from the `miniflux_account` table.

## Key Runtime Pieces
- Next.js App Router UI and API routes live in `frontend/src/app`.
- UI components live in `frontend/src/components` styled with Tailwind utility classes.
- Miniflux runs as a separate container in Docker Compose.
- Postgres is used only by Miniflux.
- Service worker (Serwist) provides offline/PWA behavior.
