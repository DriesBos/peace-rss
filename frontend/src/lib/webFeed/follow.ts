import 'server-only';
import { apiCopy } from '@/content/api';

import { mfFetchUser } from '@/lib/miniflux';
import { EMPTY_FEED_STATS, statsFromDates, type FeedStats } from '@/lib/feedStats';
import { ensureAccount } from '@/lib/reader/account';
import { syncUser } from '@/lib/reader/sync';
import {
  countWebFeeds,
  deleteWebFeedById,
  findDuplicateWebFeed,
  insertWebFeed,
  MAX_WEB_FEEDS_PER_USER,
  primeWebFeed,
  setWebFeedMinifluxId,
  WebFeedError,
  webFeedUrl,
  type AnyRule,
  type WebFeedDetection,
  type WebFeedOption,
} from './service';

/**
 * Following a page without a feed, shared by the Add feed panel
 * (/api/web-feeds) and AI agents (/api/mcp follow_web_feed), so both get
 * the same limit, duplicate check and first-items handling.
 */

/** Items left unread when a web feed starts; older ones arrive read. */
const UNREAD_AT_START = 3;

const DETECT_WINDOW_MS = 10 * 60 * 1000;
const DETECT_MAX_PER_WINDOW = 20;
const detectHits = new Map<string, number[]>();

/** Page reads per user: 20 per 10 minutes, panel and agents together. */
export function webFeedDetectLimited(userId: string): boolean {
  const now = Date.now();
  const recent = (detectHits.get(userId) ?? []).filter((t) => now - t < DETECT_WINDOW_MS);
  recent.push(now);
  detectHits.set(userId, recent);
  if (detectHits.size > 5000) detectHits.clear();
  return recent.length > DETECT_MAX_PER_WINDOW;
}

function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Default name, like the panel: "sogenhanda.com · Projects", or the page title for Watch. */
export function defaultWebFeedTitle(detection: WebFeedDetection, option: WebFeedOption): string {
  const host = hostLabel(detection.pageUrl);
  if (option.kind === 'watch') return detection.pageTitle || host;
  return `${host} · ${option.label}`;
}

export type FollowedWebFeed = FeedStats & {
  feed_id: number;
  title: string;
  feed_url: string;
};

/**
 * Stores the rule, makes the first items, then subscribes Miniflux to our
 * /feeds/web/<token>. Throws WebFeedError with a user-facing message.
 */
export async function followWebFeed(input: {
  userId: string;
  token: string;
  pageUrl: string;
  rule: AnyRule;
  title: string;
}): Promise<FollowedWebFeed> {
  const { userId, token, pageUrl, rule, title } = input;

  if ((await countWebFeeds(userId)) >= MAX_WEB_FEEDS_PER_USER) {
    throw new WebFeedError(apiCopy.webFeeds.limit(MAX_WEB_FEEDS_PER_USER), 422);
  }
  if (await findDuplicateWebFeed(userId, pageUrl, rule)) {
    throw new WebFeedError(apiCopy.webFeeds.alreadyFollowing, 409);
  }

  const webFeed = await insertWebFeed({ userId, pageUrl, title, rule });
  try {
    const hasItems = await primeWebFeed(webFeed.id);
    if (!hasItems) {
      await deleteWebFeedById(webFeed.id);
      throw new WebFeedError(apiCopy.webFeeds.nothingToFollow, 422);
    }

    const created = await mfFetchUser<{ feed_id?: number; id?: number }>(token, '/v1/feeds', {
      method: 'POST',
      body: JSON.stringify({ feed_url: webFeedUrl(webFeed.token) }),
    });
    const feedId = Number(created.feed_id ?? created.id);
    if (Number.isInteger(feedId)) await setWebFeedMinifluxId(webFeed.id, feedId);

    // A list arrives whole (34 works at once): keep only the newest few
    // unread so the list isn't flooded; the rest are there, already read.
    if (Number.isInteger(feedId)) {
      try {
        const initial = await mfFetchUser<{ entries?: Array<{ id: number }> }>(
          token,
          `/v1/feeds/${feedId}/entries?order=published_at&direction=desc&limit=250`,
        );
        const older = (initial.entries ?? []).slice(UNREAD_AT_START).map((entry) => entry.id);
        if (older.length > 0) {
          await mfFetchUser(token, '/v1/entries', {
            method: 'PUT',
            body: JSON.stringify({ entry_ids: older, status: 'read' }),
          });
        }
      } catch (markErr) {
        console.error('[web-feed] marking the first items read failed', markErr);
      }
    }

    try {
      await ensureAccount(userId, token);
      await syncUser({ userId, token });
    } catch (mirrorErr) {
      console.error('[web-feed] mirror failed', mirrorErr);
    }

    let stats: FeedStats = EMPTY_FEED_STATS;
    try {
      const recent = await mfFetchUser<{ entries?: Array<{ published_at?: string }> }>(
        token,
        `/v1/feeds/${feedId}/entries?order=published_at&direction=desc&limit=30`,
      );
      stats = statsFromDates((recent.entries ?? []).map((entry) => entry.published_at));
    } catch {
      // Cosmetic.
    }

    return { feed_id: feedId, title, feed_url: pageUrl, ...stats };
  } catch (err) {
    if (err instanceof WebFeedError) throw err;
    console.error('[web-feed] create failed', err);
    await deleteWebFeedById(webFeed.id).catch(() => {});
    throw new WebFeedError(apiCopy.webFeeds.setupFailed, 500);
  }
}
