/**
 * When a feed counts as inactive: last post over a year ago, or no posts
 * at all once it has been followed for a week (a brand-new feed may still
 * be loading). Organize's red "!" and the MCP list_feeds use this.
 */

export const INACTIVE_DAYS = 365;
const DAY_MS = 86_400_000;

export function isInactiveFeed(
  feed: { last_post_at?: string | null; created_at?: string | null },
  now = Date.now(),
): boolean {
  const last = feed.last_post_at ? Date.parse(feed.last_post_at) : NaN;
  if (!Number.isNaN(last)) return now - last > INACTIVE_DAYS * DAY_MS;
  const added = feed.created_at ? Date.parse(feed.created_at) : NaN;
  return !Number.isNaN(added) && now - added > 7 * DAY_MS;
}
