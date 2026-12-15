import 'server-only';
import { apiCopy } from '@/content/api';

import { PublicApiError } from '@/lib/apiErrors';
import {
  agentAddFeed,
  agentAddFeeds,
  agentCreateTag,
  agentDiscoverFeed,
  agentExportOpml,
  agentFindEntries,
  agentFollowWebFeed,
  agentListFeeds,
  agentListTags,
  agentRenameTag,
  agentSetFeedTags,
  agentSetSaved,
  agentTagFeeds,
  agentUpdateFeed,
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
    throw new PublicApiError(apiCopy.mcp.required(key), 400);
  }
  return value.trim();
}

function tagsArg(args: Record<string, unknown>, key = 'tags'): string[] {
  const value = args[key];
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    throw new PublicApiError(apiCopy.mcp.tagList(key), 400);
  }
  return value as string[];
}

function idArg(args: Record<string, unknown>, key: string): number {
  const value = args[key];
  if (!Number.isInteger(value) || (value as number) <= 0) {
    throw new PublicApiError(apiCopy.mcp.mustBeId(key), 400);
  }
  return value as number;
}

function optionalString(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw new PublicApiError(apiCopy.mcp.mustBeText(key), 400);
  return value;
}

function optionsArg(args: Record<string, unknown>, key = 'options'): number[] {
  const value = args[key];
  if (
    !Array.isArray(value) ||
    !value.every((item) => Number.isInteger(item) && (item as number) >= 0)
  ) {
    throw new PublicApiError(apiCopy.mcp.webFeedOptions, 400);
  }
  return value as number[];
}

const tagsSchema = {
  type: 'array',
  items: { type: 'string' },
  maxItems: 20,
  description:
    'Tag names, for example ["Design", "Long reads"]. Tags that do not exist yet are created.',
};

const TOOLS: McpTool[] = [
  {
    name: 'add_feed',
    title: 'Add feed',
    description:
      'Subscribe the user to a feed. `url` can be an RSS/Atom feed URL, a website or article page, a YouTube channel or a Medium profile. If a page has several feeds, nothing is added and the candidates are returned: call add_feed again with one of them. Optionally tags the feed. Returns the feed, or `already_subscribed` if the user has it. If the site has no RSS, returns `not_found` with `web_feed` options (sites without RSS can still be followed): show them to the user and use follow_web_feed.',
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
      'Find the RSS/Atom feeds behind a website, page, YouTube channel or Medium profile, without subscribing. Each result says whether the user already follows it (`already_subscribed_feed_id`). When a page has no feed, `web_feed` lists what Komorebi can follow there instead (a list of links on the page, links in the site\'s own data, or changes to the page text), each with a number, examples and activity, plus `other_pages` of the site worth checking (e.g. Works vs Essays). Use this to check candidates while researching.',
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
    name: 'follow_web_feed',
    title: 'Follow a site without RSS',
    description:
      'Follow a page that has no RSS feed as a web feed, using option numbers from discover_feed (or add_feed\'s `web_feed`). Only follow options the user picked; several options of one page can be followed at once. Optionally names the feed (one option only) and tags it. Each user can have up to 100 web feeds; the newest 3 items start unread. Returns one result per option: `added` with the feed, `already_following`, or `failed` with a message.',
    inputSchema: {
      type: 'object',
      properties: {
        page_url: {
          type: 'string',
          description: 'The `web_feed.page_url` from discover_feed (http/https).',
        },
        options: {
          type: 'array',
          items: { type: 'integer', minimum: 0 },
          minItems: 1,
          maxItems: 5,
          description: 'Option numbers from `web_feed.options[].option`.',
        },
        title: {
          type: 'string',
          maxLength: 200,
          description: 'Feed name. Defaults to `default_title`. Only with one option.',
        },
        tags: tagsSchema,
      },
      required: ['page_url', 'options'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    run: (ctx, args) =>
      agentFollowWebFeed(
        ctx,
        stringArg(args, 'page_url'),
        optionsArg(args),
        optionalString(args, 'title'),
        tagsArg(args),
      ),
  },
  {
    name: 'list_feeds',
    title: 'List feeds',
    description:
      "List the user's feeds with their id, title, feed URL, site URL, unread count, tag names and health: `added_at`, `last_post_at`, `inactive` (no post for a year, or none at all a week after adding; the app marks these with a red \"!\"), `fetch_error` (the last refresh failed) and `web_feed` (for sites followed without RSS: page URL and failed checks in a row, 3+ means broken). Use `filter` to list only inactive feeds, feeds with errors, or web feeds. Agents can't delete feeds: suggest which ones the user could remove in the app.",
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          enum: ['all', 'inactive', 'errors', 'web_feeds'],
          default: 'all',
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (ctx, args) => {
      const filter =
        args.filter === 'inactive' || args.filter === 'errors' || args.filter === 'web_feeds'
          ? args.filter
          : 'all';
      return { feeds: await agentListFeeds(ctx, filter) };
    },
  },
  {
    name: 'add_feeds',
    title: 'Add several feeds',
    description:
      'add_feed for up to 20 URLs in one call, each with its own optional tags. Returns one result per URL with the same statuses as add_feed (`added`, `already_subscribed`, `choose_one`, `not_found` with `web_feed` options) or `failed`. Use it after the user approved a shortlist.',
    inputSchema: {
      type: 'object',
      properties: {
        feeds: {
          type: 'array',
          minItems: 1,
          maxItems: 20,
          items: {
            type: 'object',
            properties: {
              url: { type: 'string', description: 'Feed URL or page URL (http/https).' },
              tags: tagsSchema,
            },
            required: ['url'],
            additionalProperties: false,
          },
        },
      },
      required: ['feeds'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    run: (ctx, args) => {
      const raw = args.feeds;
      if (!Array.isArray(raw)) throw new PublicApiError(apiCopy.mcp.feedList, 400);
      const items = raw.map((item) => {
        if (!item || typeof item !== 'object') throw new PublicApiError(apiCopy.mcp.feedList, 400);
        const entry = item as Record<string, unknown>;
        return { url: stringArg(entry, 'url'), tags: tagsArg(entry) };
      });
      return agentAddFeeds(ctx, items);
    },
  },
  {
    name: 'tag_feeds',
    title: 'Tag several feeds',
    description:
      'Change the tags of many feeds at once, by tag name. mode "add" (default) adds `tags` to every feed; "remove" takes them off (the tags themselves are kept); "replace" makes each feed\'s tags exactly `tags`. Missing tags are created (not for "remove"). Up to 200 feeds per call. Never deletes feeds or tags.',
    inputSchema: {
      type: 'object',
      properties: {
        feed_ids: {
          type: 'array',
          items: { type: 'integer', minimum: 1 },
          minItems: 1,
          maxItems: 200,
          description: 'Feed ids from list_feeds.',
        },
        tags: tagsSchema,
        mode: { type: 'string', enum: ['add', 'remove', 'replace'], default: 'add' },
      },
      required: ['feed_ids', 'tags'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    run: (ctx, args) => {
      const ids = args.feed_ids;
      if (!Array.isArray(ids) || !ids.every((id) => Number.isInteger(id) && (id as number) > 0)) {
        throw new PublicApiError(apiCopy.mcp.feedIdList, 400);
      }
      if (!Array.isArray(args.tags)) throw new PublicApiError(apiCopy.mcp.tagsRequired, 400);
      const mode = args.mode === 'remove' || args.mode === 'replace' ? args.mode : 'add';
      return agentTagFeeds(ctx, ids as number[], tagsArg(args), mode);
    },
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
        throw new PublicApiError(apiCopy.mcp.feedIdInvalid, 400);
      }
      if (!Array.isArray(args.tags)) {
        throw new PublicApiError(apiCopy.mcp.tagsRequired, 400);
      }
      const mode = args.mode === 'add' ? 'add' : 'replace';
      return { feed: await agentSetFeedTags(ctx, feedId as number, tagsArg(args), mode) };
    },
  },
  {
    name: 'create_tag',
    title: 'Create tag',
    description: 'Create a new tag (a group for feeds). Fails if a tag with that name exists.',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string', description: 'Tag name.' } },
      required: ['name'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    run: async (ctx, args) => ({ tag: await agentCreateTag(ctx.userId, stringArg(args, 'name')) }),
  },
  {
    name: 'rename_tag',
    title: 'Rename tag',
    description: "Rename one of the user's own tags (kind \"manual\"). Automatic tags can't be renamed.",
    inputSchema: {
      type: 'object',
      properties: {
        tag_id: { type: 'integer', minimum: 1, description: 'Tag id from list_tags.' },
        name: { type: 'string', description: 'New name.' },
      },
      required: ['tag_id', 'name'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (ctx, args) => ({
      tag: await agentRenameTag(ctx.userId, idArg(args, 'tag_id'), stringArg(args, 'name')),
    }),
  },
  {
    name: 'update_feed',
    title: 'Edit feed',
    description:
      "Change a feed's display title and/or its feed URL (for example when a site moved its feed). Use set_feed_tags for tags.",
    inputSchema: {
      type: 'object',
      properties: {
        feed_id: { type: 'integer', minimum: 1, description: 'Feed id from list_feeds.' },
        title: { type: 'string', description: 'New title shown in the app.' },
        feed_url: { type: 'string', description: 'New RSS/Atom URL.' },
      },
      required: ['feed_id'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    run: async (ctx, args) => ({
      feed: await agentUpdateFeed(ctx, idArg(args, 'feed_id'), {
        title: optionalString(args, 'title'),
        feed_url: optionalString(args, 'feed_url'),
      }),
    }),
  },
  {
    name: 'find_posts',
    title: 'Find posts',
    description:
      'Find posts (titles and links, newest first) by text, feed or saved, so they can be saved or unsaved. Returns at most 50.',
    inputSchema: {
      type: 'object',
      properties: {
        search: { type: 'string', description: 'Words in the title or text.' },
        feed_id: { type: 'integer', minimum: 1, description: 'Only posts from this feed.' },
        saved: { type: 'boolean', description: 'true = only saved posts.' },
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: (ctx, args) =>
      agentFindEntries(ctx.userId, {
        search: optionalString(args, 'search'),
        feed_id: args.feed_id === undefined ? undefined : idArg(args, 'feed_id'),
        saved: args.saved === true,
        limit: typeof args.limit === 'number' ? args.limit : undefined,
      }),
  },
  {
    name: 'set_post_saved',
    title: 'Save or unsave a post',
    description: 'Save (saved: true) or unsave (saved: false) one post, by id from find_posts.',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: { type: 'integer', minimum: 1 },
        saved: { type: 'boolean' },
      },
      required: ['post_id', 'saved'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (ctx, args) => {
      if (typeof args.saved !== 'boolean') throw new PublicApiError(apiCopy.mcp.savedBoolean, 400);
      return { post: await agentSetSaved(ctx, idArg(args, 'post_id'), args.saved) };
    },
  },
  {
    name: 'export_opml',
    title: 'Back up feeds (OPML)',
    description:
      "Export the user's subscriptions as OPML, the standard backup format other readers can import. Offer to save it to a file, using the returned filename.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: (ctx) => agentExportOpml(ctx),
  },
];

/** Sorted by name, so tools/list is stable (spec: deterministic order). */
export const MCP_TOOLS: McpTool[] = [...TOOLS].sort((a, b) => a.name.localeCompare(b.name));

