# Stack Overview

## Core

- Next.js
- React
- TypeScript
- Tailwind CSS v4 (tokens in `frontend/src/styles/app.css`), `clsx` + `tailwind-merge` via `cn()`, `class-variance-authority`
- Playwright for visual regression screenshots

## Auth

- Better Auth (self-hosted, email sign-in link, Resend for emails)

## Backend Services

- Miniflux (RSS engine and API)
- Postgres (Miniflux storage)

## Infra

- Docker Compose for local orchestration
- Caddy reverse proxy (routes `/` to frontend, `/miniflux/` to Miniflux)

## UX / Extras

- Serwist for PWA/service worker
- React Intersection Observer + IntersectionImage for lazy entry rendering
- React Three Fiber + Three for the background shader
