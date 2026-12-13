import 'server-only';

import { MinifluxApiError, mfFetchUser } from '@/lib/miniflux';
import { isYouTubeFeedUrl } from '@/lib/youtube';
import { verifyDiscoveredFeeds } from '@/lib/feedVerify';
import { resolveApplePodcastFeedUrl } from '@/lib/applePodcasts';
import { isKnownPathMatch, knownFeedsFor } from '@/lib/knownFeeds';

/**
 * Turns what a person (or an agent) typed into a feed URL: YouTube channels,
 * Medium profiles and Miniflux feed discovery. Shared by /api/feeds/create
 * and the agent API (/api/mcp).
 */

const youtubeResolveTimeoutMs = (() => {
  const value = Number(process.env.YOUTUBE_RESOLVE_TIMEOUT_MS || '6000');
  if (!Number.isFinite(value) || value <= 0) return 6000;
  return Math.floor(value);
})();

export type DiscoveredFeed = {
  url: string;
  title: string;
  type: string;
  /** From our feed check, when it could read the feed. */
  last_post_at?: string | null;
  posts_per_week?: number | null;
  posts_last_year?: number | null;
  year_capped?: boolean;
  /** The user already follows this feed. */
  following?: boolean;
  /** The site refused our check (bot wall): subscribing may fail too. */
  blocked?: boolean;
  /** Set when a section was typed (lwlies.com/reviews): this feed is for it. */
  matches_path?: boolean;
};

export type DiscoverResponse = DiscoveredFeed[];

const YOUTUBE_CHANNEL_ID_RE = /^UC[a-zA-Z0-9_-]{22}$/;
const YOUTUBE_HANDLE_RE = /^@?[a-zA-Z0-9._-]{3,30}$/;
const YOUTUBE_BARE_WORD_RE = /^[a-zA-Z0-9._-]{1,30}$/;

function isYouTubeHostName(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com'
  );
}

function buildYouTubeLongFormPlaylistId(channelId: string): string {
  return `UULF${channelId.slice(2)}`;
}

function buildYouTubeFeedUrl(channelId: string): string {
  const playlistId = buildYouTubeLongFormPlaylistId(channelId);
  return `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`;
}

function extractYouTubeChannelIdFromPath(url: URL): string | null {
  const segments = url.pathname.split('/').filter(Boolean);
  if (
    segments.length >= 2 &&
    segments[0]?.toLowerCase() === 'channel' &&
    YOUTUBE_CHANNEL_ID_RE.test(segments[1] || '')
  ) {
    return segments[1] || null;
  }
  return null;
}

function normalizeYouTubeLookupUrl(input: string): URL | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Treat bare one-word input as a YouTube handle.
  if (
    YOUTUBE_BARE_WORD_RE.test(trimmed) &&
    !trimmed.startsWith('@') &&
    !trimmed.includes('/') &&
    !trimmed.includes('://')
  ) {
    return new URL(`https://www.youtube.com/@${trimmed}/videos`);
  }

  if (
    YOUTUBE_HANDLE_RE.test(trimmed) &&
    !trimmed.includes('/') &&
    !trimmed.includes('://')
  ) {
    const handle = trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
    return new URL(`https://www.youtube.com/${handle}/videos`);
  }

  const parsed = parseHttpUrl(trimmed);
  if (!parsed || !isYouTubeHostName(parsed.hostname)) return null;

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  const first = (segments[0] || '').toLowerCase();
  const second = segments[1] || '';

  if (first.startsWith('@')) {
    return new URL(`https://www.youtube.com/${segments[0]}/videos`);
  }
  if (first === 'channel' && second) {
    return new URL(`https://www.youtube.com/channel/${second}`);
  }
  if ((first === 'c' || first === 'user') && second) {
    return new URL(`https://www.youtube.com/${first}/${second}`);
  }

  return null;
}

function extractYouTubeChannelIdFromHtml(html: string): string | null {
  const patterns = [
    /"channelId":"(UC[a-zA-Z0-9_-]{22})"/,
    /"externalId":"(UC[a-zA-Z0-9_-]{22})"/,
    /"browseId":"(UC[a-zA-Z0-9_-]{22})"/,
    /itemprop="identifier"\s+content="(UC[a-zA-Z0-9_-]{22})"/i,
    /\/channel\/(UC[a-zA-Z0-9_-]{22})/,
  ];

  for (const pattern of patterns) {
    const match = html.match(pattern);
    const candidate = match?.[1];
    if (candidate && YOUTUBE_CHANNEL_ID_RE.test(candidate)) {
      return candidate;
    }
  }

  return null;
}

function buildYouTubeLookupCandidates(lookupUrl: URL): URL[] {
  const candidates: URL[] = [new URL(lookupUrl.toString())];
  const segments = lookupUrl.pathname.split('/').filter(Boolean);
  const first = segments[0] || '';
  const second = (segments[1] || '').toLowerCase();

  if (first.startsWith('@') && second !== 'videos') {
    candidates.push(new URL(`https://www.youtube.com/${first}/videos`));
  }

  const deduped = new Map<string, URL>();
  for (const candidate of candidates) {
    deduped.set(candidate.toString(), candidate);
  }
  return Array.from(deduped.values());
}

async function fetchYouTubeChannelIdFromUrl(
  lookupUrl: URL
): Promise<string | null> {
  const direct = extractYouTubeChannelIdFromPath(lookupUrl);
  if (direct) return direct;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, youtubeResolveTimeoutMs);

  try {
    const res = await fetch(lookupUrl.toString(), {
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      cache: 'no-store',
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok) return null;

    const finalUrl = parseHttpUrl(res.url);
    const finalChannelId = finalUrl
      ? extractYouTubeChannelIdFromPath(finalUrl)
      : null;
    if (finalChannelId) return finalChannelId;

    const html = await res.text();
    return extractYouTubeChannelIdFromHtml(html);
  } catch (err) {
    console.log('YouTube channel resolution failed:', err);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchYouTubeChannelIdFromLookupUrl(
  lookupUrl: URL
): Promise<string | null> {
  const candidates = buildYouTubeLookupCandidates(lookupUrl);
  for (const candidate of candidates) {
    const channelId = await fetchYouTubeChannelIdFromUrl(candidate);
    if (channelId) return channelId;
  }
  return null;
}

export async function resolveYouTubeFeedUrlFromInput(
  input: string
): Promise<string | null> {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (isYouTubeFeedUrl(trimmed)) {
    const parsed = parseHttpUrl(trimmed);
    if (!parsed) return trimmed;
    const channelId = parsed.searchParams.get('channel_id');
    if (channelId && YOUTUBE_CHANNEL_ID_RE.test(channelId)) {
      return buildYouTubeFeedUrl(channelId);
    }
    return trimmed;
  }

  const lookupUrl = normalizeYouTubeLookupUrl(trimmed);
  if (!lookupUrl) return null;

  const channelId = await fetchYouTubeChannelIdFromLookupUrl(lookupUrl);
  if (!channelId) return null;

  return buildYouTubeFeedUrl(channelId);
}

function normalizePathname(pathname: string): string {
  const normalized = pathname.replace(/\/+$/, '');
  return normalized || '/';
}

export function parseHttpUrl(value: string): URL | null {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed;
  } catch {
    return null;
  }
}

function isMediumHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === 'medium.com' || host === 'www.medium.com' || host.endsWith('.medium.com');
}

export function resolveMediumFeedUrlFromInput(input: string): string | null {
  const parsed = parseHttpUrl(input);
  if (!parsed || !isMediumHostname(parsed.hostname)) return null;

  const host = parsed.hostname.toLowerCase();
  const pathname = normalizePathname(parsed.pathname);

  if (host !== 'medium.com' && host !== 'www.medium.com') {
    if (pathname === '/feed' || pathname.startsWith('/feed/')) {
      return parsed.toString();
    }
    return `${parsed.origin}/feed`;
  }

  if (pathname === '/' || pathname === '/feed') {
    return pathname === '/feed' ? parsed.toString() : null;
  }

  if (pathname.startsWith('/feed/')) {
    return parsed.toString();
  }

  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  const target = segments[0];
  if (!target) return null;
  return `https://medium.com/feed/${encodeURIComponent(target)}`;
}

export function hasSlugPath(url: URL): boolean {
  return normalizePathname(url.pathname) !== '/';
}

function buildLowercaseHaystack(url: URL): string {
  return `${normalizePathname(url.pathname)}${url.search}`.toLowerCase();
}

function extractPathTerms(pathname: string): string[] {
  return pathname
    .split('/')
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment).trim().toLowerCase();
      } catch {
        return segment.trim().toLowerCase();
      }
    })
    .filter(Boolean);
}

export function isLikelyInputPathMatch(inputUrl: URL, candidateFeedUrl: string): boolean {
  if (!hasSlugPath(inputUrl)) return true;

  const candidate = parseHttpUrl(candidateFeedUrl);
  if (!candidate) return false;

  if (candidate.toString() === inputUrl.toString()) return true;
  if (candidate.origin !== inputUrl.origin) return false;

  const candidatePath = normalizePathname(candidate.pathname);
  if (
    candidatePath === '/' ||
    candidatePath.startsWith('/feed') ||
    candidatePath.startsWith('/rss')
  ) {
    return false;
  }

  const stopTerms = new Set([
    'author',
    'authors',
    'contributor',
    'contributors',
    'tag',
    'tags',
    'category',
    'categories',
    'section',
    'sections',
  ]);

  const inputTerms = extractPathTerms(normalizePathname(inputUrl.pathname));
  const meaningfulTerms = inputTerms.filter(
    (term) => term.length >= 3 && !stopTerms.has(term),
  );
  const termsToMatch = meaningfulTerms.length > 0 ? meaningfulTerms : inputTerms;
  if (termsToMatch.length === 0) return false;

  const haystack = buildLowercaseHaystack(candidate);
  return termsToMatch.every((term) => haystack.includes(term));
}

/** Loose key for "is this the same feed URL": no scheme, www, or trailing slash. */
export function feedUrlKey(url: string): string {
  const parsed = parseHttpUrl(url.trim());
  if (!parsed) return url.trim().toLowerCase();
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const path = parsed.pathname.replace(/\/+$/, '');
  return `${host}${path}${parsed.search}`;
}

/** Miniflux's raw discovery; nothing found (4xx) is an empty list. */
async function minifluxDiscover(token: string, url: string): Promise<DiscoveredFeed[]> {
  try {
    const found = await mfFetchUser<DiscoverResponse>(token, '/v1/discover', {
      method: 'POST',
      body: JSON.stringify({ url }),
    });
    return Array.isArray(found) ? found : [];
  } catch (err) {
    if (err instanceof MinifluxApiError && err.publicStatus < 500) return [];
    console.log(`Feed discovery failed for ${url}:`, err);
    return [];
  }
}

/**
 * Every real feed for what was typed, to pick from before subscribing:
 * - YouTube and Medium addresses become their feed;
 * - otherwise Miniflux discovery on the typed page and on the site root, so
 *   the site's own feeds always show, even for a section page;
 * - each one checked (web pages Miniflux guessed are dropped) and given its
 *   activity (posts in the last year, latest post);
 * - feeds matching the typed path first, feeds without posts in the last
 *   year last; `following` marks the ones in `followedUrls`.
 */
export async function discoverFeedChoices(
  token: string,
  input: string,
  followedUrls: string[] = [],
): Promise<DiscoveredFeed[]> {
  const special =
    (await resolveYouTubeFeedUrlFromInput(input)) ??
    resolveMediumFeedUrlFromInput(input) ??
    (await resolveApplePodcastFeedUrl(input));

  let candidates: DiscoveredFeed[];
  const parsed = parseHttpUrl(input);
  if (special) {
    candidates = [{ url: special, title: '', type: 'rss' }];
  } else {
    const root = parsed ? `${parsed.origin}/` : null;
    // Big sites whose pages block us: their official feeds from our list.
    const known: DiscoveredFeed[] = parsed
      ? knownFeedsFor(parsed).map((feed) => ({ url: feed.url, title: feed.title, type: 'rss' }))
      : [];
    const lists = await Promise.all([
      minifluxDiscover(token, input),
      root && root !== parsed?.href ? minifluxDiscover(token, root) : Promise.resolve([]),
      Promise.resolve(known),
    ]);
    const seen = new Set<string>();
    candidates = [];
    for (const feed of lists.flat()) {
      const key = feedUrlKey(feed.url);
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push(feed);
    }
  }

  const verified = await verifyDiscoveredFeeds(candidates);
  const followed = new Set(followedUrls.map(feedUrlKey));
  // A resolved link (YouTube, Medium, Apple Podcasts) is the feed itself, so
  // its page path says nothing about which feed matches.
  const deepPath = !special && parsed && hasSlugPath(parsed) ? parsed : null;
  const knownForPath = deepPath ? knownFeedsFor(deepPath) : [];
  const matches = (feed: DiscoveredFeed) => {
    if (!deepPath) return false;
    const listed = knownForPath.find((k) => feedUrlKey(k.url) === feedUrlKey(feed.url));
    if (listed) return isKnownPathMatch(deepPath, listed);
    return isLikelyInputPathMatch(deepPath, feed.url);
  };
  const rank = (feed: DiscoveredFeed) =>
    (matches(feed) ? 0 : 2) + (feed.posts_last_year === 0 ? 1 : 0);
  return verified
    .map((feed, index) => ({
      feed: {
        ...feed,
        following: followed.has(feedUrlKey(feed.url)),
        ...(deepPath ? { matches_path: matches(feed) } : {}),
      },
      index,
    }))
    .sort((a, b) => rank(a.feed) - rank(b.feed) || a.index - b.index)
    .map(({ feed }) => feed);
}
