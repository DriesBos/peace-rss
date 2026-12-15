import 'server-only';
import { apiCopy } from '@/content/api';

import { PublicApiError } from '@/lib/apiErrors';
import { stripTrackingParams } from '@/lib/cleanUrl';
import {
  discoverFeedChoices,
  feedUrlKey,
  parseHttpUrl,
  resolveMediumFeedUrlFromInput,
  resolveYouTubeFeedUrlFromInput,
  type DiscoveredFeed,
} from '@/lib/feedDiscovery';
import { resolveApplePodcastFeedUrl } from '@/lib/applePodcasts';
import { MinifluxApiError, mfFetchUser } from '@/lib/miniflux';
import type { ReaderContext } from '@/lib/reader/account';
import {
  addFeedTags,
  createTag,
  getEntry,
  listEntries,
  listFeeds,
  listTags,
  renameTag,
  setFeedTags,
  toggleEntryStar,
  type FeedRow,
  type TagRow,
} from '@/lib/reader/queries';
import { slugifyTag } from '@/lib/reader/slug';
import { nameYouTubeFeedAfterChannel } from '@/lib/youtubeFeedTitle';
import { syncFeeds, syncUser } from '@/lib/reader/sync';

/**
 * What the agent API (/api/mcp) can do for one user: organise only. Read
 * and add feeds, edit their title/URL and tags, create and rename tags,
 * save posts and export a backup. Nothing here deletes anything, reads
 * article text, marks posts read or changes settings.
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
  const url = stripTrackingParams(input);
  if (!url) throw new PublicApiError(apiCopy.mcp.urlRequired, 400);

  const special =
    (await resolveYouTubeFeedUrlFromInput(url)) ??
    resolveMediumFeedUrlFromInput(url) ??
    (await resolveApplePodcastFeedUrl(url));
  if (!special && !parseHttpUrl(url)) {
    throw new PublicApiError(apiCopy.mcp.urlScheme, 400);
  }
  // Same list as the Add feed panel: real feeds only, the site's feeds too,
  // with posts in the last year and the latest post.
  const found = await discoverFeedChoices(ctx.token, url);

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
  if (wanted.length > 20) throw new PublicApiError(apiCopy.mcp.tooManyTags, 400);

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
  if (!feed) throw new PublicApiError(apiCopy.feeds.notFound, 404);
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
    // Only real feeds are offered (no guessing): pages without one need a
    // web feed, which agents can't make.
    return { status: 'not_found', message: apiCopy.mcp.noReadableFeed(discovered.input) };
  } else if (discovered.feeds.length === 1) {
    feedUrl = discovered.feeds[0]?.url ?? discovered.input;
  } else {
    const exact = discovered.feeds.find((feed) => feedUrlKey(feed.url) === inputKey);
    if (!exact) {
      return {
        status: 'choose_one',
        message: apiCopy.mcp.severalFeeds,
        candidates: discovered.feeds.map(
          ({ url, title, type, last_post_at, posts_last_year, year_capped, following }) => ({
            url,
            title,
            type,
            last_post_at,
            posts_last_year,
            year_capped,
            following,
          }),
        ),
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
        message: apiCopy.mcp.noReadableFeed(feedUrl),
      };
    }
    throw err;
  }

  // YouTube feeds are named after their channel, not "Videos".
  await nameYouTubeFeedAfterChannel(ctx.token, feedId, feedUrl);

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

/* ------------------------------------------------------------------ */
/* Organising: tags, feed details, saved posts, backup. Still no deletes.    */
/* ------------------------------------------------------------------ */

export async function agentCreateTag(userId: string, name: string): Promise<AgentTag> {
  const { id } = await createTag(userId, name);
  const tag = (await agentListTags(userId)).find((item) => item.id === id);
  if (!tag) throw new PublicApiError(apiCopy.tags.notFound, 404);
  return tag;
}

/** Renames a tag; only the user's own (manual) tags can be renamed. */
export async function agentRenameTag(
  userId: string,
  tagId: number,
  name: string,
): Promise<AgentTag> {
  await renameTag(userId, tagId, name);
  const tag = (await agentListTags(userId)).find((item) => item.id === tagId);
  if (!tag) throw new PublicApiError(apiCopy.tags.notFound, 404);
  return tag;
}

/** Changes a feed's title and/or feed URL in Miniflux, then mirrors it. */
export async function agentUpdateFeed(
  ctx: ReaderContext,
  feedId: number,
  changes: { title?: string; feed_url?: string },
): Promise<AgentFeed> {
  await getAgentFeed(ctx.userId, feedId);
  const payload: Record<string, string> = {};
  if (changes.title !== undefined) {
    const title = changes.title.trim();
    if (!title) throw new PublicApiError(apiCopy.mcp.titleEmpty, 400);
    payload.title = title.slice(0, 200);
  }
  if (changes.feed_url !== undefined) {
    if (!parseHttpUrl(changes.feed_url.trim())) {
      throw new PublicApiError(apiCopy.mcp.feedUrlScheme, 400);
    }
    payload.feed_url = changes.feed_url.trim();
  }
  if (Object.keys(payload).length === 0) {
    throw new PublicApiError(apiCopy.mcp.nothingToChange, 400);
  }
  try {
    await mfFetchUser(ctx.token, `/v1/feeds/${feedId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (err instanceof MinifluxApiError && err.publicStatus < 500) {
      throw new PublicApiError(
        err.body.toLowerCase().includes('already exists')
          ? apiCopy.mcp.feedUrlTaken
          : apiCopy.mcp.minifluxRefused,
        400,
      );
    }
    throw err;
  }
  await syncFeeds(ctx);
  return getAgentFeed(ctx.userId, feedId);
}

export type AgentEntry = {
  id: number;
  title: string;
  url: string;
  feed_id: number;
  feed_title: string;
  published_at: string;
  status: 'read' | 'unread';
  saved: boolean;
  tags: string[];
};

/** Finds posts to save: by text, feed or saved, newest first. */
export async function agentFindEntries(
  userId: string,
  filter: { search?: string; feed_id?: number; saved?: boolean; limit?: number },
): Promise<{ total: number; entries: AgentEntry[] }> {
  const limit = Math.min(Math.max(Math.floor(filter.limit ?? 20), 1), 50);
  const [result, names] = await Promise.all([
    listEntries(
      userId,
      {
        search: filter.search?.trim() || null,
        feedId: filter.feed_id ?? null,
        starred: filter.saved === true,
      },
      { limit, offset: 0, direction: 'desc' },
    ),
    tagNameMap(userId),
  ]);
  return {
    total: result.total,
    entries: result.entries.map((entry) => ({
      id: entry.id,
      title: entry.title,
      url: entry.url,
      feed_id: entry.feed_id,
      feed_title: entry.feed_title,
      published_at: entry.published_at,
      status: entry.status,
      saved: entry.starred,
      tags: entry.tag_ids
        .map((id) => names.get(id))
        .filter((name): name is string => Boolean(name)),
    })),
  };
}

/** Saves or unsaves a post (Miniflux "starred", and our copy), like the Save button. */
export async function agentSetSaved(
  ctx: ReaderContext,
  entryId: number,
  saved: boolean,
): Promise<{ id: number; title: string; saved: boolean }> {
  const entry = await getEntry(ctx.userId, entryId);
  if (!entry) throw new PublicApiError(apiCopy.mcp.postNotFound, 404);
  if (entry.starred !== saved) {
    try {
      await mfFetchUser<void>(ctx.token, `/v1/entries/${entryId}/bookmark`, {
        method: 'PUT',
      });
    } catch (err) {
      // We keep posts longer than Miniflux; see /api/entries/[id]/star.
      if (!(err instanceof MinifluxApiError && err.publicStatus === 404)) throw err;
    }
    await toggleEntryStar(ctx.userId, entryId);
  }
  return { id: entry.id, title: entry.title, saved };
}

/** Backup: the user's subscriptions as OPML, like Settings > Export OPML. */
export async function agentExportOpml(ctx: ReaderContext): Promise<{ opml: string }> {
  const opml = await mfFetchUser<string>(ctx.token, '/v1/export', {
    headers: { Accept: 'application/xml,text/xml,*/*' },
  });
  return { opml: typeof opml === 'string' ? opml : String(opml) };
}
