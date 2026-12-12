import 'server-only';

/**
 * Apple's public podcast directory (iTunes Search API, free, no key).
 * Apple only points at each show's own RSS feed; we follow that feed, so
 * after this lookup episodes come straight from the podcast's host.
 *
 * Apple allows roughly 20 requests a minute per IP, and the whole server is
 * one IP: answers are cached and calls beyond the budget are refused.
 */

export type PodcastResult = {
  title: string;
  author: string;
  image: string | null;
  feedUrl: string;
};

const API = 'https://itunes.apple.com';
const TIMEOUT_MS = 5000;
const CACHE_MS = 60 * 60 * 1000;
const CACHE_MAX = 500;
const CALLS_PER_MINUTE = 18;

export class ApplePodcastsBusyError extends Error {}

const cache = new Map<string, { at: number; value: unknown }>();
let callTimes: number[] = [];

async function appleJson<T>(path: string): Promise<T> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as T;

  const now = Date.now();
  callTimes = callTimes.filter((t) => now - t < 60_000);
  if (callTimes.length >= CALLS_PER_MINUTE) throw new ApplePodcastsBusyError('Apple rate budget used');
  callTimes.push(now);

  const response = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status === 403 || response.status === 429) {
    throw new ApplePodcastsBusyError(`Apple answered ${response.status}`);
  }
  if (!response.ok) throw new Error(`Apple answered ${response.status}`);
  const value = (await response.json()) as T;

  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(path, { at: now, value });
  return value;
}

type AppleResult = {
  collectionName?: string;
  artistName?: string;
  artworkUrl100?: string;
  artworkUrl600?: string;
  feedUrl?: string;
};

function toResult(item: AppleResult): PodcastResult | null {
  if (!item.feedUrl || !/^https?:\/\//i.test(item.feedUrl)) return null;
  return {
    title: item.collectionName ?? '',
    author: item.artistName ?? '',
    image: item.artworkUrl100 ?? null,
    feedUrl: item.feedUrl,
  };
}

/** The show id in an Apple Podcasts link (…/podcast/name/id1234567890). */
export function applePodcastId(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (host !== 'podcasts.apple.com' && host !== 'itunes.apple.com') return null;
  return /\/id(\d{3,15})(?:\/|$)/.exec(url.pathname)?.[1] ?? url.searchParams.get('id');
}

/** The RSS feed behind an Apple Podcasts link, or null. */
export async function resolveApplePodcastFeedUrl(input: string): Promise<string | null> {
  const id = applePodcastId(input);
  if (!id || !/^\d+$/.test(id)) return null;
  try {
    const data = await appleJson<{ results?: AppleResult[] }>(`/lookup?id=${id}&entity=podcast`);
    return (data.results ?? []).map(toResult).find(Boolean)?.feedUrl ?? null;
  } catch (err) {
    console.error('[apple-podcasts] lookup failed', err);
    return null;
  }
}

/** Shows matching a name, best first. Throws ApplePodcastsBusyError when over budget. */
export async function searchApplePodcasts(term: string): Promise<PodcastResult[]> {
  const q = term.trim().toLowerCase().slice(0, 100);
  if (q.length < 2) return [];
  const data = await appleJson<{ results?: AppleResult[] }>(
    `/search?media=podcast&entity=podcast&limit=8&term=${encodeURIComponent(q)}`,
  );
  return (data.results ?? []).map(toResult).filter((r): r is PodcastResult => r !== null);
}
