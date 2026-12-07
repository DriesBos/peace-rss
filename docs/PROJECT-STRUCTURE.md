# Project Structure

## Top Level
- `docker-compose.yml` and `docker-compose.prod.yml`: services
- `ENV-TEMPLATE.md`: environment variables template
- `infra/`: Caddy reverse proxy config
- `frontend/`: Next.js app

## Frontend (Next.js)
- `frontend/src/app/`: App Router routes, API endpoints, and page UI
- `frontend/src/app/_lib/`: route-level utilities and types
- `frontend/src/app/_reader/`: hooks used only by the reader (`ReaderApp.tsx`)
- `frontend/src/components/`: UI components, each in its own folder
- `frontend/src/hooks/`: shared hooks
- `frontend/src/lib/`: shared utilities
- `frontend/src/styles/`: `app.css` (Tailwind setup and design tokens), `entry-content.css` (article HTML), `reset.css`
- `frontend/e2e/`: Playwright visual regression screenshots

## Infra
- `infra/proxy/Caddyfile.local`: local routing
- `infra/proxy/Caddyfile.prod`: production routing, security headers, compression
