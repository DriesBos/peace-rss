import 'server-only';

import { PublicApiError } from '@/lib/apiErrors';
import {
  agentAddFeed,
  agentDiscoverFeed,
  agentListFeeds,
  agentListTags,
  agentSetFeedTags,
} from '@/lib/agentApi';
import type { ReaderContext } from '@/lib/reader/account';

/** One agent tool: its MCP definition and what it does for a user. */
export type McpTool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: Record<string, boolean | string>;
  run: (ctx: ReaderContext, args: Record<string, unknown>) => Promise<unknown>;
};

function stringArg(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  if (typeof value !== 'string' || !value.trim()) {
    throw new PublicApiError(`${key} is required`, 400);
  }
  return value.trim();
}

function tagsArg(args: Record<string, unknown>, key = 'tags'): string[] {
  const value = args[key];
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    throw new PublicApiError(`${key} must be a list of tag names`, 400);
  }
  return value as string[];
}

const tagsSchema = {
  type: 'array',
  items: { type: 'string' },
  maxItems: 20,
  description:
    'Tag names, for example ["Design", "Long reads"]. Tags that do not exist yet are created.',
};

/** Sorted by name, so tools/list is stable (spec: deterministic order). */
export const MCP_TOOLS: McpTool[] = [
  {
    name: 'add_feed',
    title: 'Add feed',
    description:
      'Subscribe the user to a feed. `url` can be an RSS/Atom feed URL, a website or article page, a YouTube channel or a Medium profile. If a page has several feeds, nothing is added and the candidates are returned: call add_feed again with one of them. Optionally tags the feed. Returns the feed, or `already_subscribed` if the user has it.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Feed URL or page URL (http/https).' },
        tags: tagsSchema,
      },
      required: ['url'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    run: (ctx, args) => agentAddFeed(ctx, stringArg(args, 'url'), tagsArg(args)),
  },
  {
    name: 'discover_feed',
    title: 'Discover feeds on a page',
    description:
      'Find the RSS/Atom feeds behind a website, page, YouTube channel or Medium profile, without subscribing. Each result says whether the user already follows it (`already_subscribed_feed_id`). Use this to check candidates while researching.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Page, site or feed URL (http/https).' },
      },
      required: ['url'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
    run: (ctx, args) => agentDiscoverFeed(ctx, stringArg(args, 'url')),
  },
  {
    name: 'list_feeds',
    title: 'List feeds',
    description:
      "List the user's feeds with their id, title, feed URL, site URL, unread count and tag names.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (ctx) => ({ feeds: await agentListFeeds(ctx.userId) }),
  },
  {
    name: 'list_tags',
    title: 'List tags',
    description:
      "List the user's tags (their way of grouping feeds) with feed and unread counts. `manual` tags are the user's own; `auto` tags (like YouTube) are set by the app.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (ctx) => ({ tags: await agentListTags(ctx.userId) }),
  },
  {
    name: 'set_feed_tags',
    title: "Set a feed's tags",
    description:
      'Change the tags of one feed, by tag name. mode "replace" (default) makes the list exactly `tags` (an empty list removes all tags from the feed); mode "add" keeps existing tags. Missing tags are created. Never deletes feeds or tags.',
    inputSchema: {
      type: 'object',
      properties: {
        feed_id: { type: 'integer', minimum: 1, description: 'Feed id from list_feeds or add_feed.' },
        tags: tagsSchema,
        mode: { type: 'string', enum: ['replace', 'add'], default: 'replace' },
      },
      required: ['feed_id', 'tags'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    run: async (ctx, args) => {
      const feedId = args.feed_id;
      if (!Number.isInteger(feedId) || (feedId as number) <= 0) {
        throw new PublicApiError('feed_id must be a feed id', 400);
      }
      if (!Array.isArray(args.tags)) {
        throw new PublicApiError('tags is required', 400);
      }
      const mode = args.mode === 'add' ? 'add' : 'replace';
      return { feed: await agentSetFeedTags(ctx, feedId as number, tagsArg(args), mode) };
    },
  },
];
