/**
 * How often a feed posts and when it last did, from its posts' dates.
 * Shared by the server (feed checks, new feeds) and the Add feed panel.
 */
export type FeedStats = {
  /** ISO date of the newest post, or null when no dates were found. */
  last_post_at: string | null;
  /** Average posts per week over the dated posts, or null with fewer than 2. */
  posts_per_week: number | null;
  /** Dated posts from the last 365 days, or null when no dates were found. */
  posts_last_year: number | null;
  /**
   * Every post the feed lists is from the last year and it lists 10 or more:
   * the feed only keeps its newest posts, so the real count may be higher.
   */
  year_capped: boolean;
};

export const EMPTY_FEED_STATS: FeedStats = {
  last_post_at: null,
  posts_per_week: null,
  posts_last_year: null,
  year_capped: false,
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function statsFromDates(dates: Array<string | Date | null | undefined>): FeedStats {
  const times = dates
    .map((value) => (value instanceof Date ? value.getTime() : value ? Date.parse(value) : NaN))
    .filter((time) => Number.isFinite(time) && time <= Date.now() + DAY_MS)
    .sort((a, b) => b - a);
  const newest = times[0];
  const oldest = times[times.length - 1];
  if (newest === undefined || oldest === undefined) {
    return EMPTY_FEED_STATS;
  }
  const yearAgo = Date.now() - 365 * DAY_MS;
  const lastYear = times.filter((time) => time >= yearAgo).length;
  // Spread over at least a day, so a burst of posts on one day isn't "infinite".
  const spanDays = Math.max((newest - oldest) / DAY_MS, 1);
  return {
    last_post_at: new Date(newest).toISOString(),
    posts_per_week: times.length >= 2 ? ((times.length - 1) / spanDays) * 7 : null,
    posts_last_year: lastYear,
    year_capped: lastYear === times.length && times.length >= 10,
  };
}

/**
 * Post dates in the start of an RSS, Atom, RDF or JSON Feed document: one
 * per item (its published date, else its updated date).
 */
export function postDatesFromFeedText(body: string): string[] {
  const text = body.trimStart();
  if (text.startsWith('{')) {
    return Array.from(text.matchAll(/"date_(?:published|modified)"\s*:\s*"([^"]+)"/g), (m) => m[1] ?? '');
  }
  const chunks = text.split(/<(?:item|entry)[\s>]/i).slice(1);
  const dates: string[] = [];
  for (const chunk of chunks) {
    const match =
      chunk.match(/<(?:pubDate|published|dc:date)[^>]*>\s*([^<]+?)\s*</i) ??
      chunk.match(/<updated[^>]*>\s*([^<]+?)\s*</i);
    if (match?.[1]) dates.push(match[1]);
  }
  return dates;
}

export type PostingRate = { count: number; per: 'day' | 'week' | 'month' | 'year' };

/**
 * The posting rate in the largest unit that gives at least 1, rounded:
 * 21/week is 3 a day, 0.08/week is 4 a year. Copy lives in content/nav.ts.
 */
export function postingRate(postsPerWeek: number | null): PostingRate | null {
  if (postsPerWeek === null || !Number.isFinite(postsPerWeek) || postsPerWeek <= 0) return null;
  const perDay = postsPerWeek / 7;
  if (perDay >= 1) return { count: Math.round(perDay), per: 'day' };
  if (postsPerWeek >= 1) return { count: Math.round(postsPerWeek), per: 'week' };
  const perMonth = (postsPerWeek * 52) / 12;
  if (perMonth >= 1) return { count: Math.round(perMonth), per: 'month' };
  return { count: Math.max(1, Math.round(postsPerWeek * 52)), per: 'year' };
}

/** Calendar days since the newest post, in the reader's time zone, or null. */
export function daysSincePost(iso: string | null, now = Date.now()): number | null {
  if (!iso) return null;
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return null;
  // Calendar days, so last night is "yesterday".
  const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((startOfDay(now) - startOfDay(time)) / DAY_MS));
}
