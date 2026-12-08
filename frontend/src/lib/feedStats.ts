/**
 * How often a feed posts and when it last did, from its posts' dates.
 * Shared by the server (feed checks, new feeds) and the Add feed panel.
 */
export type FeedStats = {
  /** ISO date of the newest post, or null when no dates were found. */
  last_post_at: string | null;
  /** Average posts per week over the dated posts, or null with fewer than 2. */
  posts_per_week: number | null;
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
    return { last_post_at: null, posts_per_week: null };
  }
  // Spread over at least a day, so a burst of posts on one day isn't "infinite".
  const spanDays = Math.max((newest - oldest) / DAY_MS, 1);
  return {
    last_post_at: new Date(newest).toISOString(),
    posts_per_week: times.length >= 2 ? ((times.length - 1) / spanDays) * 7 : null,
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

/** "About 3 posts a week", "About 2 posts a month", "Rarely". */
export function describeFrequency(postsPerWeek: number | null): string | null {
  if (postsPerWeek === null || !Number.isFinite(postsPerWeek)) return null;
  if (postsPerWeek >= 14) return `About ${Math.round(postsPerWeek / 7)} posts a day`;
  if (postsPerWeek >= 1.5) return `About ${Math.round(postsPerWeek)} posts a week`;
  if (postsPerWeek >= 0.75) return 'About 1 post a week';
  const perMonth = (postsPerWeek * 52) / 12;
  if (perMonth >= 1.5) return `About ${Math.round(perMonth)} posts a month`;
  if (perMonth >= 0.75) return 'About 1 post a month';
  return 'A few posts a year';
}

/** "Last post today", "Last post 3 days ago", "Last post 12 Mar 2025". */
export function describeLastPost(iso: string | null, now = Date.now()): string | null {
  if (!iso) return null;
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return null;
  // Calendar days in the reader's time zone, so last night is "yesterday".
  const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((startOfDay(now) - startOfDay(time)) / DAY_MS);
  if (days <= 0) return 'Last post today';
  if (days === 1) return 'Last post yesterday';
  if (days < 30) return `Last post ${days} days ago`;
  if (days < 365) {
    const months = Math.round(days / 30);
    return `Last post ${months} month${months === 1 ? '' : 's'} ago`;
  }
  return `Last post ${new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}
