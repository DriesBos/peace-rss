import 'server-only';
import { apiCopy } from '@/content/api';

import { authPool } from '@/lib/authDb';
import { isPublicHttpUrl, publicFetch, type PublicResponse } from '@/lib/publicFetch';

/**
 * Fetches pages for Web feeds, politely and once for everyone:
 * - only public http(s) hosts (never our own containers or the LAN);
 * - a shared cache per URL, so 50 people following the same page cost one
 *   request per refresh window, not 50;
 * - "not modified" checks (ETag / Last-Modified) when the window has passed,
 *   so an unchanged page costs a few hundred bytes;
 * - size and time limits.
 */

export const WEB_PAGE_CACHE_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS web_page_cache (
  url TEXT PRIMARY KEY,
  status INTEGER NOT NULL,
  final_url TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  etag TEXT,
  last_modified TEXT,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;

/** A page is fetched again at most this often, however many feeds use it. */
export const REFRESH_MS = 3 * 60 * 60 * 1000;
const TIMEOUT_MS = 12_000;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 5;
export const USER_AGENT =
  'Mozilla/5.0 (compatible; KomorebiReader/1.0; +https://komorebi-reader.com)';

export type FetchedPage = {
  status: number;
  finalUrl: string;
  contentType: string;
  body: string;
};

export class PageFetchError extends Error {
  constructor(
    message: string,
    readonly reason: 'blocked' | 'unreachable' | 'http' | 'too_large' | 'not_html',
    readonly status?: number,
  ) {
    super(message);
  }
}

async function readBody(res: PublicResponse): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      throw new PageFetchError(apiCopy.webFeeds.tooLarge, 'too_large');
    }
    chunks.push(value);
  }
  const charset = res.headers.get('content-type')?.match(/charset=([\w-]+)/i)?.[1];
  const bytes = Buffer.concat(chunks);
  try {
    return new TextDecoder(charset || 'utf-8').decode(bytes);
  } catch {
    return bytes.toString('utf8');
  }
}

type CacheRow = {
  status: number;
  final_url: string;
  content_type: string;
  body: string;
  etag: string | null;
  last_modified: string | null;
  fetched_at: Date;
};

async function fetchLive(
  rawUrl: string,
  conditional: { etag: string | null; lastModified: string | null } | null,
): Promise<(FetchedPage & { etag: string | null; lastModified: string | null }) | 'not_modified'> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new PageFetchError(apiCopy.webFeeds.notAWebAddress, 'blocked');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      if (!(await isPublicHttpUrl(url))) {
        throw new PageFetchError(apiCopy.webFeeds.notAllowed, 'blocked');
      }
      const headers: Record<string, string> = {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/javascript;q=0.9,*/*;q=0.5',
      };
      if (conditional?.etag) headers['If-None-Match'] = conditional.etag;
      if (conditional?.lastModified) headers['If-Modified-Since'] = conditional.lastModified;
      const res = await publicFetch(url, {
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
      const location = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && location) {
        await res.body?.cancel().catch(() => {});
        url = new URL(location, url);
        continue;
      }
      if (res.status === 304 && conditional) {
        await res.body?.cancel().catch(() => {});
        return 'not_modified';
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        throw new PageFetchError(apiCopy.webFeeds.siteAnswered(res.status), 'http', res.status);
      }
      return {
        status: res.status,
        finalUrl: url.toString(),
        contentType: res.headers.get('content-type') ?? '',
        body: await readBody(res),
        etag: res.headers.get('etag'),
        lastModified: res.headers.get('last-modified'),
      };
    }
    throw new PageFetchError(apiCopy.webFeeds.tooManyRedirects, 'unreachable');
  } catch (err) {
    if (err instanceof PageFetchError) throw err;
    throw new PageFetchError(apiCopy.webFeeds.noResponse, 'unreachable');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The page, from the shared cache when it was fetched within REFRESH_MS
 * (or `maxAgeMs`), otherwise from the site.
 */
export async function fetchPage(url: string, maxAgeMs = REFRESH_MS): Promise<FetchedPage> {
  const { rows } = await authPool.query<CacheRow>(
    `SELECT status, final_url, content_type, body, etag, last_modified, fetched_at
       FROM web_page_cache WHERE url = $1`,
    [url],
  );
  const cached = rows[0];
  if (cached && Date.now() - cached.fetched_at.getTime() < maxAgeMs) {
    return {
      status: cached.status,
      finalUrl: cached.final_url,
      contentType: cached.content_type,
      body: cached.body,
    };
  }

  const live = await fetchLive(
    url,
    cached ? { etag: cached.etag, lastModified: cached.last_modified } : null,
  );
  if (live === 'not_modified' && cached) {
    await authPool.query(`UPDATE web_page_cache SET fetched_at = now() WHERE url = $1`, [url]);
    return {
      status: cached.status,
      finalUrl: cached.final_url,
      contentType: cached.content_type,
      body: cached.body,
    };
  }
  if (live === 'not_modified') throw new PageFetchError('Unexpected 304', 'unreachable');

  await authPool.query(
    `INSERT INTO web_page_cache (url, status, final_url, content_type, body, etag, last_modified, fetched_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now())
     ON CONFLICT (url) DO UPDATE SET
       status = EXCLUDED.status, final_url = EXCLUDED.final_url,
       content_type = EXCLUDED.content_type, body = EXCLUDED.body,
       etag = EXCLUDED.etag, last_modified = EXCLUDED.last_modified,
       fetched_at = now()`,
    [url, live.status, live.finalUrl, live.contentType, live.body, live.etag, live.lastModified],
  );
  return live;
}

/** Drops cached pages no Web feed has used for a week. */
export async function pruneWebPageCache(): Promise<void> {
  await authPool.query(
    `DELETE FROM web_page_cache WHERE fetched_at < now() - interval '7 days'`,
  );
}

/** Very small robots.txt check: is `path` disallowed for every bot or for us? */
export async function isDisallowedByRobots(pageUrl: string): Promise<boolean> {
  let robotsUrl: string;
  let path: string;
  try {
    const url = new URL(pageUrl);
    robotsUrl = `${url.origin}/robots.txt`;
    path = `${url.pathname}${url.search}`;
  } catch {
    return false;
  }
  let text = '';
  try {
    const page = await fetchPage(robotsUrl, 24 * 60 * 60 * 1000);
    if (!/text\/plain/i.test(page.contentType)) return false; // a catch-all HTML page
    text = page.body;
  } catch {
    return false;
  }
  let applies = false;
  let sawRule = false;
  const disallow: string[] = [];
  const allow: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, '').trim();
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const value = m[2]!.trim();
    if (key === 'user-agent') {
      if (sawRule) {
        applies = false;
        sawRule = false;
      }
      if (value === '*' || /komorebi/i.test(value)) applies = true;
    } else if (key === 'disallow' || key === 'allow') {
      sawRule = true;
      if (!applies || !value) continue;
      (key === 'allow' ? allow : disallow).push(value);
    }
  }
  const matches = (rule: string) => {
    const pattern = rule.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    const anchored = pattern.endsWith('\\$') ? `${pattern.slice(0, -2)}$` : pattern;
    return new RegExp(`^${anchored}`).test(path);
  };
  const longest = (rules: string[]) =>
    rules.filter(matches).reduce((max, rule) => Math.max(max, rule.length), -1);
  return longest(disallow) > longest(allow);
}
