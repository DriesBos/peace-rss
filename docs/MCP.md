# MCP server

Users can let their own AI agents research feeds and add them for them. The
app hosts a remote MCP server at `/api/mcp` (production:
`https://komorebi-reader.com/api/mcp`).

## For users

1. Menu > Settings (cog) > **MCP**.
2. Copy the server URL and the token (or the setup prompt, which you paste into your agent so it connects itself).
   Each user has one token. **Regenerate token** replaces it, and the old one stops
   working right away.
3. Add the server to the agent:

   **Claude Code**

   ```sh
   claude mcp add --transport http komorebi https://komorebi-reader.com/api/mcp \
     --header "Authorization: Bearer kmr_…"
   ```

   **Cursor** (`~/.cursor/mcp.json`), and most other clients with the same shape:

   ```json
   {
     "mcpServers": {
       "komorebi": {
         "url": "https://komorebi-reader.com/api/mcp",
         "headers": { "Authorization": "Bearer kmr_…" }
       }
     }
   }
   ```

   **Codex** (`~/.codex/config.toml`):

   ```toml
   [mcp_servers.komorebi]
   url = "https://komorebi-reader.com/api/mcp"
   bearer_token_env_var = "KOMOREBI_TOKEN"
   ```

4. Ask the agent something like: "Find 10 good independent blogs about type
   design, show me a shortlist, then add the ones I pick with the tag Type."
   Sites without RSS work too: "Follow the Works page of sogenhanda.com."

Claude.ai (web, desktop, mobile) and ChatGPT custom connectors expect OAuth
sign-in rather than a pasted token, so they don't work with tokens yet.

## Tools

| Tool | What it does |
| - | - |
| `list_feeds` | The user's feeds: id, title, feed URL, site URL, unread count, tag names, plus health: `added_at`, `last_post_at`, `inactive` (same rule as Organize's red "!", `lib/feedActivity.ts`), `fetch_error` (Miniflux's last refresh error) and `web_feed` (page URL, failed checks in a row). `filter`: `all`, `inactive`, `errors`, `web_feeds`. |
| `list_tags` | The user's tags with feed and unread counts (`manual` or `auto`). |
| `discover_feed` | Finds the real feeds behind a site, page, YouTube channel or Medium profile (the page's and the site's) without subscribing, each with posts in the last year and latest post; flags ones the user already follows. When there is no feed, `web_feed` lists the page's web-feed options (numbered, with examples and activity) and `other_pages` of the site to try. |
| `add_feed` | Subscribes to a feed or page URL, optionally with tag names. Returns candidates instead of guessing when there are several feeds, and `not_found` when there is no real feed (with `web_feed` options when the page can be followed as a web feed). |
| `follow_web_feed` | Follows a page without RSS as a web feed: `page_url` plus the option numbers the user picked (up to 5 at once), optional `title` (one option only) and tags. One result per option: `added`, `already_following` or `failed`. |
| `add_feeds` | `add_feed` for up to 20 URLs (each with its own tags), one result per URL. |
| `tag_feeds` | Tags many feeds at once (up to 200): `add` (default), `remove` (takes tags off, keeps the tags) or `replace`. |
| `set_feed_tags` | Sets a feed's tags by name (`replace` or `add`). Missing tags are created. |
| `update_feed` | Changes a feed's title and/or feed URL. |
| `create_tag` | Creates a tag. |
| `rename_tag` | Renames one of the user's own (manual) tags. |
| `find_posts` | Finds posts by text, feed or saved (titles and links only, max 50). |
| `set_post_saved` | Saves or unsaves one post (Miniflux "starred"). |
| `export_opml` | Returns the subscriptions as OPML, for a backup. |

Web feeds for agents work like the Add feed panel (see `docs/WEB-FEEDS.md`):
the same detection, the same limit of 100 web feeds per user, the same
duplicate check and the same "newest 3 unread" start. Agents never follow a
page on their own: `discover_feed`/`add_feed` only return the options, and
`follow_web_feed` follows the option numbers the agent passes (the page is read
again from the 30-minute page cache, so the numbers match). Page reads share
the panel's rate limit of 20 per user per 10 minutes. Removing a web feed is
still done by the user in the app.

Agents can only organise. There are no delete tools (feeds, tags or posts),
and agents can't read article text, mark posts read, or change settings. The
token works only on `/api/mcp`: every other API route needs a browser session.

## How it works

- Route: `frontend/src/app/api/mcp/route.ts`. Stateless Streamable HTTP: one
  JSON-RPC message per POST, one JSON answer, no sessions or SSE (GET/DELETE
  answer 405). Speaks the `initialize` handshake (2025-03-26 to 2025-11-25) and
  the stateless 2026-07-28 protocol (`server/discover`, `_meta` versions).
  Protocol code: `frontend/src/lib/mcp/protocol.ts`; tools:
  `frontend/src/lib/mcp/tools.ts`; feed/tag logic: `frontend/src/lib/agentApi.ts`
  (reuses `lib/reader/queries.ts`, `lib/reader/sync.ts` and
  `lib/feedDiscovery.ts`, the same discovery the Add feed panel uses, and
  `lib/webFeed/service.ts` + `lib/webFeed/follow.ts`, shared with
  `/api/web-feeds`).
- Auth: `Authorization: Bearer kmr_…`. One token per user in the auth
  database (`komorebi_auth`), table `mcp_token`: a SHA-256 hash for lookups and
  a copy encrypted with `MINIFLUX_TOKEN_KEY` so Settings > MCP can show it
  again. `last_used_at` is updated on each call. Code:
  `frontend/src/lib/mcpToken.ts`. The token is read and replaced with a
  browser session only (`GET`/`POST /api/mcp-token`), never with the token.
- The `mcp_token` table is created on app startup by `migrateAuthDatabase()`
  (`CREATE TABLE IF NOT EXISTS`), like `miniflux_account`. No manual
  migration step; it is backed up with `komorebi_auth` by `scripts/backup.sh`.
