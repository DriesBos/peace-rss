# Web feeds (sites without RSS)

Komorebi can follow a web page that publishes no feed. Miniflux only reads
real feeds, so the app serves one: every web feed is a page URL plus a rule,
and Miniflux subscribes to `/feeds/web/<token>` like to any other feed.

## Flow

1. Add feed always lists the page's and the site's real RSS feeds first. Under
   the list (or as the main button when there are none) sits "Create a web
   feed". Web feeds are only made on request, never after a failed subscribe.
2. "Create a web feed" calls `POST /api/web-feeds/detect { url }`. It returns options:
   - **list**: a group of links that repeats with the same structure (a blog
     index, a list of works). Stored as a tag/class "signature" path.
   - **script**: for JavaScript-built pages (e.g. sogenhanda.com) the links in
     the site's own scripts (`data.js`), grouped by path shape (`/project-*.html`).
   - **watch**: one post each time the page's main text changes (menus and
     footers skipped); the post shows the new lines.
   Each list option carries `posts_last_year` and `last_post_at` from the
   dates on the page; when the page shows none, the newest item's own page is
   read once for its published date (meta tags, JSON-LD, `<time>`).
   It also returns the site's menu pages (Works, Essays…), which the panel can
   add below the first page's options. One option is followed at a time.
3. `POST /api/web-feeds { page_url, rule, title }` stores the feed, makes the
   first items, then creates the Miniflux feed at `/feeds/web/<token>`.

## Cost and politeness

- One shared page cache per URL (`web_page_cache`): however many people follow
  a page, it's fetched at most every 3 hours (`REFRESH_MS`), with
  ETag/Last-Modified "not modified" checks after that.
- Our Atom answers carry an ETag, so Miniflux's hourly checks are cheap.
- Max 100 web feeds per user, 20 detections per 10 minutes, 2 MB per page,
  robots.txt respected, only public hosts (same SSRF guard as feed discovery).
- The SSRF guard lives in `lib/publicFetch.ts`: `isPublicHttpUrl` checks the
  URL before every request and redirect hop (private, reserved and
  IPv4-mapped IPv6 ranges), and `publicFetch` checks the address again when
  the socket connects, so DNS rebinding can't reach our containers either.
- After 3 failed checks in a row the feed gets one post saying Komorebi can't
  read the page anymore. Organize also marks feeds without posts for a month.

## Code

- `frontend/src/lib/webFeed/`: `html.ts` (tiny HTML parser), `extract.ts`
  (list + watch), `scripts.ts` (site data), `fetchPage.ts` (cache, robots),
  `atom.ts`, `service.ts` (tables, detect, refresh), `follow.ts` (follow a
  page: limit, duplicate check, first items; shared detect rate limit).
- Routes: `app/api/web-feeds/detect`, `app/api/web-feeds`, `app/feeds/web/[token]`.
- AI agents: `discover_feed` / `add_feed` return web-feed options and
  `follow_web_feed` follows the picked ones, through the same code (see `docs/MCP.md`).
- Tables (auth database, created on startup): `web_feed`, `web_feed_item`, `web_page_cache`.

## Environment

- `WEB_FEED_BASE_URL`: the origin Miniflux uses to read web feeds. Defaults to
  `BETTER_AUTH_URL` (prod: https://komorebi-reader.com, so Miniflux goes out
  and back in through Caddy). Local dev (`pnpm dev`) sets
  `http://host.docker.internal:3000` and lets Miniflux reach private addresses
  (`FETCHER_ALLOW_PRIVATE_NETWORKS=1`, dev overlay only).
- Not supported: pages that need a browser to show anything and keep their
  data elsewhere (an API call instead of a script file). Those get a clear
  "built with JavaScript" message.
