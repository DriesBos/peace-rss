import 'server-only';
import { apiCopy } from '@/content/api';

import { createHash, randomBytes } from 'node:crypto';
import { authPool } from '@/lib/authDb';
import {
  detect,
  extractItems,
  isWebFeedRule,
  mainTextOf,
  type ListRule,
  type WebFeedItem,
} from './extract';
import { parseHtml } from './html';
import {
  detectFromScripts,
  extractFromScripts,
  isScriptRule,
  scriptSourcesOf,
  type ScriptRule,
} from './scripts';
import {
  fetchPage,
  isDisallowedByRobots,
  PageFetchError,
  REFRESH_MS,
  WEB_PAGE_CACHE_TABLE_SQL,
} from './fetchPage';
import { htmlParagraphs, renderAtom, type AtomItem } from './atom';
import { statsFromDates } from '@/lib/feedStats';

/**
 * Web feeds: a feed we serve for a web page that has none. Each one is a
 * page URL plus a rule (list, site data or watch). Miniflux subscribes to
 * /feeds/web/<token> like to any other feed; that route refreshes the
 * items at most every REFRESH_MS and answers Atom.
 */

export type AnyRule = ListRule | ScriptRule | { mode: 'watch' };

export const MAX_WEB_FEEDS_PER_USER = 100;
const MAX_STORED_ITEMS = 200;
const MAX_FEED_ITEMS = 100;
/** After this many failed checks in a row, the feed says so in a post. */
const BROKEN_AFTER = 3;
const WATCH_MIN_TEXT = 40;
const DETECT_MAX_AGE_MS = 30 * 60 * 1000;

export const WEB_FEED_TABLES_SQL = `
${WEB_PAGE_CACHE_TABLE_SQL};
CREATE TABLE IF NOT EXISTS web_feed (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  page_url TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  rule JSONB NOT NULL,
  miniflux_feed_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_checked_at TIMESTAMPTZ,
  last_ok_at TIMESTAMPTZ,
  failure_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  watch_text TEXT,
  watch_hash TEXT
);
CREATE INDEX IF NOT EXISTS web_feed_user_idx ON web_feed (user_id);
CREATE TABLE IF NOT EXISTS web_feed_item (
  web_feed_id BIGINT NOT NULL REFERENCES web_feed(id) ON DELETE CASCADE,
  guid TEXT NOT NULL,
  link TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  content TEXT,
  image TEXT,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (web_feed_id, guid)
);
CREATE INDEX IF NOT EXISTS web_feed_item_recent_idx ON web_feed_item (web_feed_id, published_at DESC)`;

export function isAnyRule(value: unknown): value is AnyRule {
  return isWebFeedRule(value) || isScriptRule(value);
}

export class WebFeedError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

// ---------------------------------------------------------------------------
// Detection (the Add feed step)

export type WebFeedOption = {
  /** "list" = links on the page, "script" = links in the site's own data. */
  kind: 'list' | 'script' | 'watch';
  rule: AnyRule;
  label: string;
  count: number;
  preview: Array<Pick<WebFeedItem, 'title' | 'link' | 'image' | 'publishedAt'>>;
  /** Items dated in the last 365 days, or null when unknown. */
  posts_last_year: number | null;
  /** The page may list more than it shows (pagination): "10+". */
  year_capped: boolean;
  /** Newest item's date: from the page, else from the newest item's own page. */
  last_post_at: string | null;
};

export type WebFeedDetection = {
  pageUrl: string;
  pageTitle: string;
  options: WebFeedOption[];
  /** Section pages worth trying (Works, Blog…). */
  pages: Array<{ label: string; url: string }>;
  /** Nothing to follow, and the page looks built by JavaScript. */
  scripted: boolean;
};

function htmlish(contentType: string, body: string): boolean {
  return /html/i.test(contentType) || /^\s*(?:<!doctype html|<html)/i.test(body.slice(0, 500));
}

async function scriptTexts(html: string, pageUrl: string, maxAgeMs: number): Promise<string[]> {
  const { inline, srcs } = scriptSourcesOf(html, pageUrl);
  const texts = [...inline];
  const fetched = await Promise.all(
    srcs.map((src) => fetchPage(src, maxAgeMs).then((p) => p.body).catch(() => '')),
  );
  return [...texts, ...fetched.filter(Boolean)];
}

function pluralLabel(label: string): string {
  return /s$/i.test(label) ? label : `${label}s`;
}

/** How active a list is, from the dates its items show on the page. */
function activityOf(
  items: WebFeedItem[],
): Pick<WebFeedOption, 'posts_last_year' | 'last_post_at' | 'year_capped'> {
  const stats = statsFromDates(items.map((item) => item.publishedAt));
  return {
    posts_last_year: stats.posts_last_year,
    last_post_at: stats.last_post_at,
    year_capped: stats.posts_last_year !== null && stats.posts_last_year === items.length && items.length >= 10,
  };
}

/**
 * A list without dates (lwlies.com/reviews): read the newest and the oldest
 * item's own pages for when they were published. Newest = latest post; if
 * the oldest is from the last year, every listed item is ("10+": the site
 * may have more on its next page).
 */
async function activityFromItemPages(
  items: WebFeedItem[],
): Promise<Pick<WebFeedOption, 'posts_last_year' | 'last_post_at' | 'year_capped'>> {
  const newest = items[0]?.link;
  const oldest = items.length > 1 ? items[items.length - 1]?.link : undefined;
  const [newestAt, oldestAt] = await Promise.all([
    newest ? publishedDateOf(newest) : null,
    oldest ? publishedDateOf(oldest) : null,
  ]);
  const yearAgo = Date.now() - 365 * 86_400_000;
  const allInYear = oldestAt !== null && Date.parse(oldestAt) >= yearAgo;
  return {
    last_post_at: newestAt,
    posts_last_year: allInYear ? items.length : null,
    year_capped: allInYear && items.length >= 10,
  };
}

const PUBLISHED_META =
  /<meta[^>]+(?:property|name|itemprop)=["'](?:article:published_time|og:published_time|datePublished|date|dc\.date|pubdate)["'][^>]*>/gi;

/** When a single post says it was published, from its page's meta tags or first <time>. */
async function publishedDateOf(url: string): Promise<string | null> {
  try {
    const page = await fetchPage(url, DETECT_MAX_AGE_MS);
    const head = page.body.slice(0, 200_000);
    const candidates: string[] = [];
    for (const tag of head.match(PUBLISHED_META) ?? []) {
      const content = tag.match(/content=["']([^"']+)["']/i)?.[1];
      if (content) candidates.push(content);
    }
    const jsonLd = head.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1];
    if (jsonLd) candidates.push(jsonLd);
    const time = head.match(/<time[^>]+datetime=["']([^"']+)["']/i)?.[1];
    if (time) candidates.push(time);
    for (const value of candidates) {
      const at = Date.parse(value);
      if (Number.isFinite(at) && at <= Date.now() + 86_400_000) return new Date(at).toISOString();
    }
  } catch {
    // No date is fine: the row says so.
  }
  return null;
}

export async function detectWebFeed(rawUrl: string): Promise<WebFeedDetection> {
  if (await isDisallowedByRobots(rawUrl)) {
    throw new WebFeedError(apiCopy.webFeeds.robots);
  }
  let page;
  try {
    page = await fetchPage(rawUrl, DETECT_MAX_AGE_MS);
  } catch (err) {
    throw new WebFeedError(
      err instanceof PageFetchError && err.reason === 'blocked'
        ? apiCopy.webFeeds.blocked
        : apiCopy.webFeeds.unreachable,
      422,
    );
  }
  if (!htmlish(page.contentType, page.body)) {
    throw new WebFeedError(apiCopy.webFeeds.notAWebPage, 422);
  }

  const found = detect(page.body, page.finalUrl);
  // Every item of each option, for its activity (not sent to the client).
  const itemsOf = new Map<WebFeedOption, WebFeedItem[]>();
  const options: WebFeedOption[] = found.candidates.map((c) => {
    const items = extractItems(page.body, page.finalUrl, c.rule);
    const option: WebFeedOption = {
      kind: 'list',
      rule: c.rule,
      label: c.label,
      count: c.count,
      preview: c.preview.map(({ title, link, image, publishedAt }) => ({ title, link, image, publishedAt })),
      ...activityOf(items),
    };
    itemsOf.set(option, items);
    return option;
  });

  // JavaScript-built pages: the list often still sits in the site's scripts.
  if (options.length === 0 || found.looksScripted) {
    const texts = await scriptTexts(page.body, page.finalUrl, DETECT_MAX_AGE_MS);
    for (const c of detectFromScripts(texts, page.finalUrl)) {
      const items = extractFromScripts(texts, page.finalUrl, c.rule);
      const option: WebFeedOption = {
        kind: 'script',
        rule: c.rule,
        label: pluralLabel(c.label),
        count: c.count,
        preview: c.preview.map(({ title, link, image, publishedAt }) => ({ title, link, image, publishedAt })),
        ...activityOf(items),
      };
      itemsOf.set(option, items);
      options.push(option);
    }
  }

  if (found.canWatch && !found.looksScripted) {
    options.push({
      kind: 'watch',
      rule: { mode: 'watch' },
      label: apiCopy.webFeeds.changesLabel,
      count: 0,
      preview: [],
      posts_last_year: null,
      last_post_at: null,
      year_capped: false,
    });
  }

  const shown = options.slice(0, 5);
  await Promise.all(
    shown.map(async (option) => {
      const items = itemsOf.get(option);
      if (option.kind === 'watch' || option.last_post_at || !items?.length) return;
      Object.assign(option, await activityFromItemPages(items));
    }),
  );

  return {
    pageUrl: page.finalUrl,
    pageTitle: found.pageTitle,
    options: shown,
    pages: found.pages,
    scripted: options.length === 0 && found.looksScripted,
  };
}

// ---------------------------------------------------------------------------
// Storage

type WebFeedRow = {
  id: string;
  user_id: string;
  token: string;
  page_url: string;
  title: string;
  rule: AnyRule;
  created_at: Date;
  last_checked_at: Date | null;
  failure_count: number;
  watch_text: string | null;
  watch_hash: string | null;
};

export async function countWebFeeds(userId: string): Promise<number> {
  const { rows } = await authPool.query<{ n: string }>(
    `SELECT count(*) AS n FROM web_feed WHERE user_id = $1`,
    [userId],
  );
  return Number(rows[0]?.n ?? 0);
}

/** A user's web feeds with their health, keyed by feed token. */
export async function listWebFeedHealth(userId: string): Promise<
  Map<string, { page_url: string; failure_count: number; last_error: string | null; last_ok_at: string | null }>
> {
  const { rows } = await authPool.query<{
    token: string;
    page_url: string;
    failure_count: number;
    last_error: string | null;
    last_ok_at: Date | null;
  }>(
    `SELECT token, page_url, failure_count, last_error, last_ok_at FROM web_feed WHERE user_id = $1`,
    [userId],
  );
  return new Map(
    rows.map((row) => [
      row.token,
      {
        page_url: row.page_url,
        failure_count: row.failure_count,
        last_error: row.last_error,
        last_ok_at: row.last_ok_at ? row.last_ok_at.toISOString() : null,
      },
    ]),
  );
}

export function webFeedBaseUrl(): string {
  const base = process.env.WEB_FEED_BASE_URL || process.env.BETTER_AUTH_URL || 'http://localhost:3000';
  return base.replace(/\/+$/, '');
}

export function webFeedUrl(token: string): string {
  return `${webFeedBaseUrl()}/feeds/web/${token}`;
}

/** The token at the end of one of our feed URLs, if it is one. */
export function webFeedTokenOf(feedUrl: string): string | null {
  return feedUrl.match(/\/feeds\/web\/([A-Za-z0-9_-]{16,64})\/?$/)?.[1] ?? null;
}

export async function insertWebFeed(input: {
  userId: string;
  pageUrl: string;
  title: string;
  rule: AnyRule;
}): Promise<{ id: string; token: string }> {
  const token = randomBytes(24).toString('base64url');
  const { rows } = await authPool.query<{ id: string }>(
    `INSERT INTO web_feed (user_id, token, page_url, title, rule)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [input.userId, token, input.pageUrl, input.title, JSON.stringify(input.rule)],
  );
  return { id: rows[0]!.id, token };
}

export async function setWebFeedMinifluxId(id: string, feedId: number): Promise<void> {
  await authPool.query(`UPDATE web_feed SET miniflux_feed_id = $2 WHERE id = $1`, [id, feedId]);
}

export async function deleteWebFeedById(id: string): Promise<void> {
  await authPool.query(`DELETE FROM web_feed WHERE id = $1`, [id]);
}

/** When the Miniflux feed goes, its Web feed goes too. */
export async function deleteWebFeedForFeed(userId: string, feedUrl: string): Promise<void> {
  const token = webFeedTokenOf(feedUrl);
  if (!token) return;
  await authPool.query(`DELETE FROM web_feed WHERE user_id = $1 AND token = $2`, [userId, token]);
}

export async function findDuplicateWebFeed(userId: string, pageUrl: string, rule: AnyRule): Promise<boolean> {
  const { rows } = await authPool.query(
    `SELECT 1 FROM web_feed WHERE user_id = $1 AND page_url = $2 AND rule = $3::jsonb LIMIT 1`,
    [userId, pageUrl, JSON.stringify(rule)],
  );
  return rows.length > 0;
}

async function getByToken(token: string): Promise<WebFeedRow | null> {
  const { rows } = await authPool.query<WebFeedRow>(
    `SELECT id, user_id, token, page_url, title, rule, created_at, last_checked_at,
            failure_count, watch_text, watch_hash
       FROM web_feed WHERE token = $1`,
    [token],
  );
  return rows[0] ?? null;
}

async function getById(id: string): Promise<WebFeedRow | null> {
  const { rows } = await authPool.query<WebFeedRow>(
    `SELECT id, user_id, token, page_url, title, rule, created_at, last_checked_at,
            failure_count, watch_text, watch_hash
       FROM web_feed WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

type NewItem = {
  guid: string;
  link: string;
  title: string;
  summary: string;
  content: string | null;
  image: string | null;
  publishedAt: Date;
};

async function insertItems(feedId: string, items: NewItem[]): Promise<void> {
  for (const item of items) {
    await authPool.query(
      `INSERT INTO web_feed_item (web_feed_id, guid, link, title, summary, content, image, published_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (web_feed_id, guid) DO NOTHING`,
      [feedId, item.guid, item.link, item.title, item.summary, item.content, item.image, item.publishedAt],
    );
  }
  await authPool.query(
    `DELETE FROM web_feed_item WHERE web_feed_id = $1 AND guid NOT IN (
       SELECT guid FROM web_feed_item WHERE web_feed_id = $1
       ORDER BY published_at DESC LIMIT ${MAX_STORED_ITEMS})`,
    [feedId],
  );
}

// ---------------------------------------------------------------------------
// Refreshing

function sha1(text: string): string {
  return createHash('sha1').update(text).digest('hex');
}

/**
 * Items keep the page's order: undated ones get "now", one minute apart
 * from the top down, so the newest-looking item sorts first.
 */
function toNewItems(items: WebFeedItem[]): NewItem[] {
  const now = Date.now();
  return items.map((item, index) => ({
    guid: item.link,
    link: item.link,
    title: item.title,
    summary: item.summary,
    content: null,
    image: item.image,
    publishedAt: item.publishedAt ? new Date(item.publishedAt) : new Date(now - index * 60_000),
  }));
}

async function listOrScriptItems(row: WebFeedRow, html: string, finalUrl: string): Promise<WebFeedItem[]> {
  if (row.rule.mode === 'list') return extractItems(html, finalUrl, row.rule);
  if (row.rule.mode === 'script') {
    const texts = await scriptTexts(html, finalUrl, REFRESH_MS);
    return extractFromScripts(texts, finalUrl, row.rule);
  }
  return [];
}

/** Lines that are in `next` but weren't in `previous`. */
function addedLines(previous: string, next: string): string[] {
  const before = new Set(previous.split('\n'));
  return next.split('\n').filter((line) => line.length > 1 && !before.has(line));
}

async function refreshWatch(row: WebFeedRow, html: string): Promise<boolean> {
  const text = mainTextOf(parseHtml(html));
  if (text.length < WATCH_MIN_TEXT) return false;
  const hash = sha1(text);
  if (hash === row.watch_hash) return true;

  const now = new Date();
  if (!row.watch_hash) {
    await insertItems(row.id, [
      {
        guid: `start-${hash}`,
        link: row.page_url,
        title: `Following changes to ${row.title || row.page_url}`,
        summary: text.slice(0, 280),
        content: `<p>Komorebi checks this page every few hours. Each change shows up here as a new post.</p>${htmlParagraphs(text.slice(0, 2000))}`,
        image: null,
        publishedAt: now,
      },
    ]);
  } else {
    const added = addedLines(row.watch_text ?? '', text);
    if (added.length > 0) {
      const shown = added.slice(0, 40);
      await insertItems(row.id, [
        {
          guid: `change-${hash}`,
          link: `${row.page_url}#komorebi-${hash.slice(0, 8)}`,
          title: `${row.title || 'Page'}: ${(shown.find((line) => line.length >= 12) ?? shown[0]!).slice(0, 80)}`,
          summary: shown.join(' ').slice(0, 280),
          content: `<p>New on the page:</p>${htmlParagraphs(shown.join('\n'))}${
            added.length > shown.length ? `<p>…and ${added.length - shown.length} more lines.</p>` : ''
          }`,
          image: null,
          publishedAt: now,
        },
      ]);
    }
  }
  await authPool.query(`UPDATE web_feed SET watch_text = $2, watch_hash = $3 WHERE id = $1`, [
    row.id,
    text,
    hash,
  ]);
  return true;
}

async function recordFailure(row: WebFeedRow, message: string): Promise<void> {
  const { rows } = await authPool.query<{ failure_count: number }>(
    `UPDATE web_feed SET last_checked_at = now(), failure_count = failure_count + 1, last_error = $2
     WHERE id = $1 RETURNING failure_count`,
    [row.id, message],
  );
  if ((rows[0]?.failure_count ?? 0) === BROKEN_AFTER) {
    const month = new Date().toISOString().slice(0, 7);
    await insertItems(row.id, [
      {
        guid: `broken-${month}`,
        link: row.page_url,
        title: `Komorebi can't read ${row.title || 'this page'} anymore`,
        summary: message,
        content: `<p>The last ${BROKEN_AFTER} checks failed: ${htmlParagraphs(message)}</p><p>The page may have changed its layout. Delete this feed and add the page again from Add feed to set it up fresh.</p>`,
        image: null,
        publishedAt: new Date(),
      },
    ]);
  }
}

/** Fetches the page and stores new items, at most every REFRESH_MS. */
export async function refreshWebFeed(row: WebFeedRow, force = false): Promise<void> {
  if (!force && row.last_checked_at && Date.now() - row.last_checked_at.getTime() < REFRESH_MS) return;
  let ok = false;
  let message = '';
  try {
    const page = await fetchPage(row.page_url, force ? DETECT_MAX_AGE_MS : REFRESH_MS);
    if (row.rule.mode === 'watch') {
      ok = await refreshWatch(row, page.body);
      if (!ok) message = apiCopy.webFeeds.noTextToWatch;
    } else {
      const items = await listOrScriptItems(row, page.body, page.finalUrl);
      if (items.length > 0) {
        await insertItems(row.id, toNewItems(items));
        ok = true;
      } else {
        message = apiCopy.webFeeds.listGone;
      }
    }
  } catch (err) {
    message = err instanceof Error ? err.message : apiCopy.webFeeds.unreadable;
  }
  if (ok) {
    await authPool.query(
      `UPDATE web_feed SET last_checked_at = now(), last_ok_at = now(), failure_count = 0, last_error = NULL
       WHERE id = $1`,
      [row.id],
    );
  } else {
    await recordFailure(row, message);
  }
}

/** Creates the first items right away, so the subscription isn't empty. */
export async function primeWebFeed(id: string): Promise<boolean> {
  const row = await getById(id);
  if (!row) return false;
  await refreshWebFeed(row, true);
  const { rows } = await authPool.query(`SELECT 1 FROM web_feed_item WHERE web_feed_id = $1 LIMIT 1`, [id]);
  return rows.length > 0;
}

/** The Atom document for /feeds/web/<token>, or null for an unknown token. */
export async function webFeedAtom(token: string): Promise<string | null> {
  const row = await getByToken(token);
  if (!row) return null;
  try {
    await refreshWebFeed(row);
  } catch (err) {
    console.error('[web-feed] refresh failed', err);
  }
  const { rows } = await authPool.query<{
    guid: string;
    link: string;
    title: string;
    summary: string;
    content: string | null;
    image: string | null;
    published_at: Date;
  }>(
    `SELECT guid, link, title, summary, content, image, published_at
       FROM web_feed_item WHERE web_feed_id = $1
      ORDER BY published_at DESC LIMIT ${MAX_FEED_ITEMS}`,
    [row.id],
  );
  const items: AtomItem[] = rows.map((r) => ({
    guid: r.guid,
    link: r.link,
    title: r.title,
    summary: r.summary,
    content: r.content,
    image: r.image,
    publishedAt: r.published_at,
  }));
  return renderAtom({
    id: `web-feed:${row.token.slice(0, 12)}`,
    title: row.title || row.page_url,
    pageUrl: row.page_url,
    selfUrl: webFeedUrl(row.token),
    items,
  });
}
