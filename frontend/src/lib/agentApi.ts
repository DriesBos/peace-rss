import 'server-only';

import { PublicApiError } from '@/lib/apiErrors';
import {
  discoverFeedsForUrl,
  parseHttpUrl,
  resolveMediumFeedUrlFromInput,
  resolveYouTubeFeedUrlFromInput,
  type DiscoveredFeed,
} from '@/lib/feedDiscovery';
import { MinifluxApiError, mfFetchUser } from '@/lib/miniflux';
import type { ReaderContext } from '@/lib/reader/account';
import {
  addFeedTags,
  createTag,
  listFeeds,
  listTags,
  setFeedTags,
  type FeedRow,
  type TagRow,
} from '@/lib/reader/queries';
import { slugifyTag } from '@/lib/reader/slug';
import { syncFeeds, syncUser } from '@/lib/reader/sync';

/**
 * What the agent API (/api/mcp) can do for one user: read feeds and tags,
 * find feeds, add feeds and tag them. Nothing here deletes anything.
 */

export type AgentFeed = {
  id: number;
  title: string;
  feed_url: string;
  site_url: string;
  unread_count: number;
  tags: string[];
};

export type AgentTag = {
  id: number;
  name: string;
  /** "manual" tags are the user's own; "auto" tags are set by the app. */
  kind: 'manual' | 'auto';
  feed_count: number;
  unread_count: number;
};

function toAgentTag(tag: TagRow): AgentTag {
  return {
    id: tag.id,
    name: tag.title,
    kind: tag.kind,
    feed_count: tag.feed_count,
    unread_count: tag.total_unread,
  };
}

function toAgentFeed(feed: FeedRow, tagNames: Map<number, string>): AgentFeed {
  return {
    id: feed.id,
    title: feed.title,
    feed_url: feed.feed_url,
    site_url: feed.site_url,
    unread_count: feed.unread_count,
    tags: feed.tag_ids
      .map((id) => tagNames.get(id))
      .filter((name): name is string => Boolean(name)),
  };
}

async function tagNameMap(userId: string): Promise<Map<number, string>> {
  return new Map((await listTags(userId)).map((tag) => [tag.id, tag.title]));
}

/** Loose key for "is this the same feed URL": no scheme, www, or trailing slash. */
function feedUrlKey(url: string): string {
  const parsed = parseHttpUrl(url.trim());
  if (!parsed) return url.trim().toLowerCase();
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const path = parsed.pathname.replace(/\/+$/, '');
  return `${host}${path}${parsed.search}`;
}

export async function agentListFeeds(userId: string): Promise<AgentFeed[]> {
  const [feeds, names] = await Promise.all([
    listFeeds(userId),
    tagNameMap(userId),
  ]);
  return feeds.map((feed) => toAgentFeed(feed, names));
}

export async function agentListTags(userId: string): Promise<AgentTag[]> {
  return (await listTags(userId)).map(toAgentTag);
}

export type DiscoverResult = {
  input: string;
  feeds: (DiscoveredFeed & { already_subscribed_feed_id: number | null })[];
};

/** The feeds behind a page, site, YouTube channel or Medium profile. */
export async function agentDiscoverFeed(
  ctx: ReaderContext,
  input: string,
): Promise<DiscoverResult> {
  const url = input.trim();
  if (!url) throw new PublicApiError('url is required', 400);

  let found: DiscoveredFeed[] = [];
  const special =
    (await resolveYouTubeFeedUrlFromInput(url)) ??
    resolveMediumFeedUrlFromInput(url);
  if (special) {
    found = [{ url: special, title: '', type: 'rss' }];
  } else {
    if (!parseHttpUrl(url)) {
      throw new PublicApiError('url must start with http:// or https://', 400);
    }
    try {
      found = await discoverFeedsForUrl(ctx.token, url);
    } catch (err) {
      // Miniflux answers 4xx when it finds nothing on the page.
      if (!(err instanceof MinifluxApiError) || err.publicStatus >= 500) {
        throw err;
      }
      found = [];
    }
  }

  const existing = new Map(
    (await listFeeds(ctx.userId)).map((feed) => [feedUrlKey(feed.feed_url), feed.id]),
  );
  return {
    input: url,
    feeds: (found ?? []).map((feed) => ({
      ...feed,
      already_subscribed_feed_id: existing.get(feedUrlKey(feed.url)) ?? null,
    })),
  };
}

/** Tag ids for tag names; creates manual tags that don't exist yet. */
async function resolveTagNames(userId: string, names: string[]): Promise<number[]> {
  const wanted = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
  if (wanted.length === 0) return [];
  if (wanted.length > 20) throw new PublicApiError('Use at most 20 tags', 400);

  const bySlug = new Map((await listTags(userId)).map((tag) => [tag.slug, tag.id]));
  const ids: number[] = [];
  for (const name of wanted) {
    const slug = slugifyTag(name);
    if (!slug) continue;
    let id = bySlug.get(slug);
    if (id === undefined) {
      id = (await createTag(userId, name)).id;
      bySlug.set(slug, id);
    }
    ids.push(id);
  }
  return ids;
}

async function getAgentFeed(userId: string, feedId: number): Promise<AgentFeed> {
  const [feeds, names] = await Promise.all([listFeeds(userId), tagNameMap(userId)]);
  const feed = feeds.find((row) => row.id === feedId);
  if (!feed) throw new PublicApiError('Feed not found', 404);
  return toAgentFeed(feed, names);
}

export type AddFeedResult =
  | { status: 'added'; feed: AgentFeed }
  | { status: 'already_subscribed'; feed: AgentFeed }
  | { status: 'choose_one'; message: string; candidates: DiscoveredFeed[] }
  | { status: 'not_found'; message: string };

/**
 * Subscribes to a feed. `url` may be a feed URL or a page/site URL; a page
 * with several feeds returns the candidates instead of guessing.
 */
export async function agentAddFeed(
  ctx: ReaderContext,
  input: string,
  tags: string[],
): Promise<AddFeedResult> {
  const discovered = await agentDiscoverFeed(ctx, input);
  const inputKey = feedUrlKey(discovered.input);

  let feedUrl: string;
  if (discovered.feeds.length === 0) {
    // Let Miniflux try the URL itself: some feeds don't advertise themselves.
    feedUrl = discovered.input;
  } else if (discovered.feeds.length === 1) {
    feedUrl = discovered.feeds[0]?.url ?? discovered.input;
  } else {
    const exact = discovered.feeds.find((feed) => feedUrlKey(feed.url) === inputKey);
    if (!exact) {
      return {
        status: 'choose_one',
        message:
          'This page has several feeds. Call add_feed again with one of the candidate URLs.',
        candidates: discovered.feeds.map(({ url, title, type }) => ({ url, title, type })),
      };
    }
    feedUrl = exact.url;
  }

  const existingId =
    discovered.feeds.find((feed) => feed.url === feedUrl)?.already_subscribed_feed_id ??
    (await listFeeds(ctx.userId)).find(
      (feed) => feedUrlKey(feed.feed_url) === feedUrlKey(feedUrl),
    )?.id;
  if (existingId) {
    if (tags.length) {
      await addFeedTags(ctx.userId, existingId, await resolveTagNames(ctx.userId, tags));
    }
    return { status: 'already_subscribed', feed: await getAgentFeed(ctx.userId, existingId) };
  }

  let feedId: number;
  try {
    const created = await mfFetchUser<{ feed_id?: number; id?: number }>(
      ctx.token,
      '/v1/feeds',
      { method: 'POST', body: JSON.stringify({ feed_url: feedUrl }) },
    );
    feedId = Number(created.feed_id ?? created.id);
  } catch (err) {
    if (err instanceof MinifluxApiError && err.publicStatus < 500) {
      const body = err.body.toLowerCase();
      if (body.includes('already exists')) {
        await syncFeeds(ctx);
        const match = (await listFeeds(ctx.userId)).find(
          (feed) => feedUrlKey(feed.feed_url) === feedUrlKey(feedUrl),
        );
        if (match) {
          return { status: 'already_subscribed', feed: await getAgentFeed(ctx.userId, match.id) };
        }
      }
      return {
        status: 'not_found',
        message: `No readable RSS or Atom feed at ${feedUrl}. Try discover_feed on the site's home page, or look for a /feed, /rss or /atom.xml URL.`,
      };
    }
    throw err;
  }

  // Mirror the feed row now so it can be tagged; posts follow in the background.
  await syncFeeds(ctx);
  if (tags.length && Number.isInteger(feedId)) {
    await setFeedTags(ctx.userId, feedId, await resolveTagNames(ctx.userId, tags));
  }
  void syncUser(ctx).catch((err) => console.error('[agent] sync after add failed', err));

  return { status: 'added', feed: await getAgentFeed(ctx.userId, feedId) };
}

/** Replaces (or adds to) a feed's tags, by name. Missing tags are created. */
export async function agentSetFeedTags(
  ctx: ReaderContext,
  feedId: number,
  tags: string[],
  mode: 'replace' | 'add',
): Promise<AgentFeed> {
  const tagIds = await resolveTagNames(ctx.userId, tags);
  if (mode === 'add') {
    await getAgentFeed(ctx.userId, feedId);
    await addFeedTags(ctx.userId, feedId, tagIds);
  } else {
    await setFeedTags(ctx.userId, feedId, tagIds);
  }
  return getAgentFeed(ctx.userId, feedId);
}
