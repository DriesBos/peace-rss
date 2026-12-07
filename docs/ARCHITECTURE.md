# Architecture

## High-Level Flow
1. Browser requests `http://localhost/`.
2. Caddy routes `/` to the Next.js frontend. In production only Miniflux's media proxy (`/miniflux/proxy/`) is public; the app talks to Miniflux over the internal network.
3. Next.js API routes proxy and manage Miniflux data.
4. Miniflux reads/writes feeds in Postgres.

## Auth Flow
- Better Auth runs inside the Next.js app (`/api/auth/*`, config in `frontend/src/lib/auth.ts`) with its tables in a separate `komorebi_auth` database on the same Postgres. The app creates the database and tables on startup (`instrumentation.ts`).
- Sign-in is by email link only (Better Auth `magicLink` plugin): one email field signs up new users and signs in existing ones. There are no passwords. The emailed link opens `/?mode=magic&token=...`, and the landing page verifies the token from the browser so mail scanners that pre-open links cannot use it up. Links expire after 15 minutes and work once. The email field also accepts a pasted sign-in link and signs in with it; this is how the iOS home-screen app signs in, because the emailed link opens in Safari, which does not share the app's cookies.
- Sessions last 90 days and slide forward with use.
- API routes call `requireMinifluxToken()` (`frontend/src/lib/minifluxAuth.ts`), which reads the session and the user's encrypted Miniflux token from the `miniflux_account` table.

## Key Runtime Pieces
- Next.js App Router UI and API routes live in `frontend/src/app`.
- `app/page.tsx` is a server component: it shows the signed-out landing page (`LandingPage`: a WebGL light background in `KomorebiLight`, feature rows, and sign up / sign in in `SignInModal`, which holds the email-link form) or the reader (`app/ReaderApp.tsx`, client). It checks on the server whether the account is synced and passes the Miniflux preferences, so a returning reader's lists load without waiting on `/api/bootstrap`. Tips, Updates, About and Notifications are static and public.
- List requests (`/api/entries`) carry no article HTML; the reader loads one post's content from `/api/entries/[id]` when it opens and prefetches the neighbours.
- List thumbnails are resized by Next's image optimizer (`lib/thumbnail.ts`, `images` in `next.config.ts`); Caddy only serves `/_next/image` to browsers with a session cookie.
- The React Compiler is on (`next.config.ts`); keep `pnpm lint` clean, its react-hooks rules flag code it can't optimize.
- UI components live in `frontend/src/components` styled with Tailwind utility classes.
- Miniflux runs as a separate container in Docker Compose.
- Postgres is used only by Miniflux.
- Service worker (Serwist) provides offline/PWA behavior.
