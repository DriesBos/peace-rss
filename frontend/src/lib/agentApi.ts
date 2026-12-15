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
import { opmlFilename } from '@/lib/opmlFilename';
import { isInactiveFeed } from '@/lib/feedActivity';
import {
  countWebFeeds,
  detectWebFeed,
  listWebFeedHealth,
  webFeedTokenOf,
  MAX_WEB_FEEDS_PER_USER,
  WebFeedError,
  type WebFeedDetection,
} from '@/lib/webFeed/service';
import {
  defaultWebFeedTitle,
  followWebFeed,
  webFeedDetectLimited,
} from '@/lib/webFeed/follow';

/**
 * What the agent API (/api/mcp) can do for one user: organise only. Read
 * and add feeds (also web feeds for sites without RSS), edit their
 * title/URL and tags, create and rename tags, save posts and export a backup. Nothing here deletes anything, reads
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

/** list_feeds rows: the feed plus how healthy it is. */
export type AgentFeedWithHealth = AgentFeed & {
  added_at: string;
  /** Newest post still held (old posts are cleaned up after a while). */
  last_post_at: string | null;
  /** Same rule as Organize's "!": no post for a year, or none at all after a week. */
  inactive: boolean;
  /** The last refresh failed: Miniflux's message (null when fine or unknown). */
  fetch_error: string | null;
  /** Set for sites followed without RSS. */
  web_feed: {
    page_url: string;
    /** Failed page checks in a row (3+ = broken, a notice post is added). */
    failed_checks: number;
    last_error: string | null;
    last_ok_at: string | null;
  } | null;
};

export type FeedHealthFilter = 'all' | 'inactive' | 'errors' | 'web_feeds';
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

type MinifluxFeedHealth = {
  id: number;
  parsing_error_count?: number;
  parsing_error_message?: string;
};

/** Fetch errors per feed id, straight from Miniflux (the mirror has none). */
async function fetchErrors(token: string): Promise<Map<number, string>> {
  try {
    const feeds = await mfFetchUser<MinifluxFeedHealth[]>(token, '/v1/feeds');
    return new Map(
      (Array.isArray(feeds) ? feeds : [])
        .filter((feed) => (feed.parsing_error_count ?? 0) > 0)
        .map((feed) => [feed.id, feed.parsing_error_message?.trim() || apiCopy.mcp.fetchFailed]),
    );
  } catch (err) {
    console.error('[agent] reading feed errors failed', err);
    return new Map();
  }
}

export async function agentListFeeds(
  ctx: ReaderContext,
  filter: FeedHealthFilter = 'all',
): Promise<AgentFeedWithHealth[]> {
  const [feeds, names, errors, webFeeds] = await Promise.all([
    listFeeds(ctx.userId),
    tagNameMap(ctx.userId),
    fetchErrors(ctx.token),
    listWebFeedHealth(ctx.userId),
  ]);
  const now = Date.now();
  const rows = feeds.map((feed): AgentFeedWithHealth => {
    const token = webFeedTokenOf(feed.feed_url);
    const web = token ? webFeeds.get(token) : undefined;
    return {
      ...toAgentFeed(feed, names),
      added_at: feed.created_at,
      last_post_at: feed.last_post_at,
      inactive: isInactiveFeed(feed, now),
      fetch_error: errors.get(feed.id) ?? null,
      web_feed: web
        ? {
            page_url: web.page_url,
            failed_checks: web.failure_count,
            last_error: web.last_error,
            last_ok_at: web.last_ok_at,
          }
        : null,
    };
  });
  switch (filter) {
    case 'inactive':
      return rows.filter((row) => row.inactive);
    case 'errors':
      return rows.filter(
        (row) => row.fetch_error !== null || (row.web_feed?.failed_checks ?? 0) > 0,
      );
    case 'web_feeds':
      return rows.filter((row) => row.web_feed !== null);
    default:
      return rows;
  }
}

export async function agentListTags(userId: string): Promise<AgentTag[]> {
  return (await listTags(userId)).map(toAgentTag);
}

export type DiscoverResult = {
  input: string;
  feeds: (DiscoveredFeed & { already_subscribed_feed_id: number | null })[];
  /** Only when there is no real feed: what can be followed as a web feed. */
  web_feed?: AgentWebFeedDetection;
};

// ---------------------------------------------------------------------------
// Web feeds: following a page that has no RSS (same code as the Add feed
// panel). Agents get the options, then follow the ones the user picks.

export type AgentWebFeedOption = {
  /** Pass to follow_web_feed. Stable while the page doesn't change. */
  option: number;
  /** list = links on the page, script = links in the site's own data, watch = changes to the page text. */
  kind: 'list' | 'script' | 'watch';
  label: string;
  /** The name it gets if followed without a title. */
  default_title: string;
  /** Items on the page now (0 for watch). */
  item_count: number;
  examples: Array<{ title: string; link: string; published_at: string | null }>;
  posts_last_year: number | null;
  last_post_at: string | null;
};

export type AgentWebFeedDetection = {
  page_url: string;
  page_title: string;
  options: AgentWebFeedOption[];
  /** The site's section pages (Works, Blog…): run discover_feed on them for more options. */
  other_pages: Array<{ label: string; url: string }>;
  /** Nothing followable and the page looks built by JavaScript. */
  javascript_only: boolean;
  web_feeds_used: number;
  web_feeds_limit: number;
  how_to_follow: string;
};

async function detectForAgent(userId: string, url: string): Promise<WebFeedDetection> {
  if (webFeedDetectLimited(userId)) {
    throw new PublicApiError(apiCopy.generic.tooManyTries, 429);
  }
  try {
    return await detectWebFeed(url);
  } catch (err) {
    if (err instanceof WebFeedError) throw new PublicApiError(err.message, err.status);
    throw err;
  }
}

function toAgentWebFeed(detection: WebFeedDetection, used: number): AgentWebFeedDetection {
  return {
    page_url: detection.pageUrl,
    page_title: detection.pageTitle,
    options: detection.options.map((option, index) => ({
      option: index,
      kind: option.kind,
      label: option.label,
      default_title: defaultWebFeedTitle(detection, option),
      item_count: option.count,
      examples: option.preview.slice(0, 3).map((item) => ({
        title: item.title,
        link: item.link,
        published_at: item.publishedAt,
      })),
      posts_last_year: option.posts_last_year,
      last_post_at: option.last_post_at,
    })),
    other_pages: detection.pages,
    javascript_only: detection.scripted,
    web_feeds_used: used,
    web_feeds_limit: MAX_WEB_FEEDS_PER_USER,
    how_to_follow:
      detection.options.length > 0
        ? apiCopy.mcp.webFeedHowTo
        : detection.scripted
          ? apiCopy.mcp.webFeedScripted
          : apiCopy.mcp.webFeedNothing,
  };
}

/** Web feed options for a page, or an error message when it can't be read. */
async function webFeedFallback(
  ctx: ReaderContext,
  url: string,
): Promise<{ web_feed?: AgentWebFeedDetection; web_feed_error?: string }> {
  if (!parseHttpUrl(url)) return {};
  try {
    const [detection, used] = await Promise.all([
      detectForAgent(ctx.userId, url),
      countWebFeeds(ctx.userId),
    ]);
    return { web_feed: toAgentWebFeed(detection, used) };
  } catch (err) {
    if (err instanceof PublicApiError) return { web_feed_error: err.publicMessage };
    console.error('[agent] web feed detection failed', err);
    return { web_feed_error: apiCopy.webFeeds.readFailed };
  }
}

/** What can be followed on a page without a feed. */
export async function agentDetectWebFeed(
  ctx: ReaderContext,
  input: string,
): Promise<AgentWebFeedDetection> {
  const url = stripTrackingParams(input);
  if (!url) throw new PublicApiError(apiCopy.mcp.urlRequired, 400);
  if (!parseHttpUrl(url)) throw new PublicApiError(apiCopy.mcp.urlScheme, 400);
  const [detection, used] = await Promise.all([
    detectForAgent(ctx.userId, url),
    countWebFeeds(ctx.userId),
  ]);
  return toAgentWebFeed(detection, used);
}

export type FollowWebFeedResult = {
  page_url: string;
  results: Array<
    | { option: number; status: 'added'; feed: AgentFeed }
    | { option: number; status: 'already_following' | 'failed'; message: string }
  >;
  web_feeds_used: number;
  web_feeds_limit: number;
};

/**
 * Follows one or more options of a page (re-read from the short page
 * cache, so the indexes match what discover_feed returned). Never
 * subscribes to anything the agent didn't pick.
 */
export async function agentFollowWebFeed(
  ctx: ReaderContext,
  input: string,
  options: number[],
  title: string | undefined,
  tags: string[],
): Promise<FollowWebFeedResult> {
  const url = stripTrackingParams(input);
  if (!url) throw new PublicApiError(apiCopy.mcp.urlRequired, 400);
  if (!parseHttpUrl(url)) throw new PublicApiError(apiCopy.mcp.urlScheme, 400);
  const picked = [...new Set(options)];
  if (picked.length === 0 || picked.length > 5) {
    throw new PublicApiError(apiCopy.mcp.webFeedOptions, 400);
  }
  if (title !== undefined && picked.length > 1) {
    throw new PublicApiError(apiCopy.mcp.webFeedOneTitle, 400);
  }

  const detection = await detectForAgent(ctx.userId, url);
  const tagIds = tags.length ? await resolveTagNames(ctx.userId, tags) : [];
  const results: FollowWebFeedResult['results'] = [];

  for (const index of picked) {
    const option = detection.options[index];
    if (!option) {
      results.push({
        option: index,
        status: 'failed',
        message: apiCopy.mcp.webFeedNoOption(index, detection.options.length),
      });
      continue;
    }
    const name = (title?.trim() || defaultWebFeedTitle(detection, option)).slice(0, 200);
    try {
      const followed = await followWebFeed({
        userId: ctx.userId,
        token: ctx.token,
        pageUrl: detection.pageUrl,
        rule: option.rule,
        title: name,
      });
      if (tagIds.length && Number.isInteger(followed.feed_id)) {
        await setFeedTags(ctx.userId, followed.feed_id, tagIds);
      }
      results.push({
        option: index,
        status: 'added',
        feed: await getAgentFeed(ctx.userId, followed.feed_id),
      });
    } catch (err) {
      if (!(err instanceof WebFeedError)) throw err;
      results.push({
        option: index,
        status: err.status === 409 ? 'already_following' : 'failed',
        message: err.message,
      });
    }
  }

  return {
    page_url: detection.pageUrl,
    results,
    web_feeds_used: await countWebFeeds(ctx.userId),
    web_feeds_limit: MAX_WEB_FEEDS_PER_USER,
  };
}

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
  const feeds = (found ?? []).map((feed) => ({
    ...feed,
    already_subscribed_feed_id: existing.get(feedUrlKey(feed.url)) ?? null,
  }));
  // No RSS: offer what the Add feed panel offers, a web feed of the page.
  if (feeds.length === 0 && !special) {
    return { input: url, feeds, ...(await webFeedFallback(ctx, url)) };
  }
  return { input: url, feeds };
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
  | {
      status: 'not_found';
      message: string;
      web_feed?: AgentWebFeedDetection;
      web_feed_error?: string;
    };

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
    // Only real feeds are subscribed (no guessing). A page without one can
    // be followed as a web feed: discover_feed already read its options.
    return {
      status: 'not_found',
      message: discovered.web_feed?.options.length
        ? apiCopy.mcp.noFeedTryWebFeed(discovered.input)
        : apiCopy.mcp.noReadableFeed(discovered.input),
      ...(discovered.web_feed ? { web_feed: discovered.web_feed } : {}),
    };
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
      // Like the Add feed panel: a page whose feed won't load may still be
      // followable as a web feed.
      const fallback = await webFeedFallback(ctx, discovered.input);
      return {
        status: 'not_found',
        message: fallback.web_feed?.options.length
          ? apiCopy.mcp.noFeedTryWebFeed(discovered.input)
          : apiCopy.mcp.noReadableFeed(feedUrl),
        ...fallback,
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

export type BulkTagResult = {
  updated: AgentFeed[];
  failed: Array<{ feed_id: number; message: string }>;
};

/**
 * Tags many feeds in one go. mode "add" adds the tags, "remove" takes
 * them off (the tags themselves stay), "replace" sets exactly `tags`.
 */
export async function agentTagFeeds(
  ctx: ReaderContext,
  feedIds: number[],
  tags: string[],
  mode: 'replace' | 'add' | 'remove',
): Promise<BulkTagResult> {
  const ids = [...new Set(feedIds)];
  if (ids.length === 0 || ids.length > 200) {
    throw new PublicApiError(apiCopy.mcp.feedIdList, 400);
  }
  // Removing never creates tags: look the names up instead.
  let tagIds: number[];
  if (mode === 'remove') {
    const bySlug = new Map((await listTags(ctx.userId)).map((tag) => [tag.slug, tag.id]));
    tagIds = tags
      .map((name) => bySlug.get(slugifyTag(name)))
      .filter((id): id is number => id !== undefined);
  } else {
    tagIds = await resolveTagNames(ctx.userId, tags);
  }

  const current = new Map((await listFeeds(ctx.userId)).map((feed) => [feed.id, feed.tag_ids]));
  const failed: BulkTagResult['failed'] = [];
  const done: number[] = [];
  for (const feedId of ids) {
    const existing = current.get(feedId);
    if (!existing) {
      failed.push({ feed_id: feedId, message: apiCopy.feeds.notFound });
      continue;
    }
    try {
      if (mode === 'add') {
        await addFeedTags(ctx.userId, feedId, tagIds);
      } else if (mode === 'remove') {
        const drop = new Set(tagIds);
        await setFeedTags(ctx.userId, feedId, existing.filter((id) => !drop.has(id)));
      } else {
        await setFeedTags(ctx.userId, feedId, tagIds);
      }
      done.push(feedId);
    } catch (err) {
      if (!(err instanceof PublicApiError)) throw err;
      failed.push({ feed_id: feedId, message: err.publicMessage });
    }
  }

  const [feeds, names] = await Promise.all([listFeeds(ctx.userId), tagNameMap(ctx.userId)]);
  const doneSet = new Set(done);
  return {
    updated: feeds.filter((feed) => doneSet.has(feed.id)).map((feed) => toAgentFeed(feed, names)),
    failed,
  };
}

export type BulkAddResult = {
  results: Array<{ url: string } & (AddFeedResult | { status: 'failed'; message: string })>;
};

/** add_feed for up to 20 URLs, one after the other; one failure doesn't stop the rest. */
export async function agentAddFeeds(
  ctx: ReaderContext,
  items: Array<{ url: string; tags: string[] }>,
): Promise<BulkAddResult> {
  if (items.length === 0 || items.length > 20) {
    throw new PublicApiError(apiCopy.mcp.feedList, 400);
  }
  const results: BulkAddResult['results'] = [];
  for (const item of items) {
    try {
      results.push({ url: item.url, ...(await agentAddFeed(ctx, item.url, item.tags)) });
    } catch (err) {
      results.push({
        url: item.url,
        status: 'failed',
        message: err instanceof PublicApiError ? err.publicMessage : apiCopy.mcp.addFailed,
      });
      if (!(err instanceof PublicApiError)) console.error('[agent] bulk add failed', err);
    }
  }
  return { results };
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
export async function agentExportOpml(ctx: ReaderContext): Promise<{ filename: string; opml: string }> {
  const opml = await mfFetchUser<string>(ctx.token, '/v1/export', {
    headers: { Accept: 'application/xml,text/xml,*/*' },
  });
  return { filename: opmlFilename(), opml: typeof opml === 'string' ? opml : String(opml) };
}
