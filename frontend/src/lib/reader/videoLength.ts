import 'server-only';

import { dbQuery } from '@/lib/reader/db';
import { extractYouTubeVideoId } from '@/lib/youtube';

/**
 * Real video lengths for the list's media mark (reader.entries.media_seconds).
 *
 * Miniflux's reading_time can't be trusted for videos: without a working
 * watch-time fetch it is a word count of the description, so every YouTube
 * post read "1 min". We look lengths up ourselves after each background sync
 * and keep them in our own column, which re-syncs never overwrite. Posts
 * mirrored before this existed are filled in the same way, newest first,
 * a batch per run.
 *
 * - YouTube: the Data API (YOUTUBE_API_KEY, 1 quota unit per 50 videos)
 *   when set, else the watch page (lengthSeconds / itemprop=duration),
 *   which YouTube may answer with a consent or bot wall from servers.
 * - Vimeo: public oEmbed, which includes `duration`.
 *
 * Failed lookups are retried a few times (MAX_ATTEMPTS, RETRY_AFTER), so
 * premieres and live streams get their length once they've aired.
 */

const API_BATCH = 50;
/** Rows per run with an API key, and without (one page fetch each). */
const API_ROWS_PER_RUN = 200;
const PAGE_ROWS_PER_RUN = 15;
const PAGE_DELAY_MS = 1000;
const TIMEOUT_MS = 8000;
const MAX_ATTEMPTS = 4;
const RETRY_AFTER = '6 hours';

const VIDEO_URL_SQL = `e.url ~* '^https?://([a-z0-9-]+\\.)*(youtube\\.com|youtu\\.be|vimeo\\.com)/'`;

type Row = { id: string; url: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** ISO 8601 duration as YouTube uses it ("PT1H2M3S", "P1DT2H") in seconds. */
export function parseIsoDuration(value: string): number | null {
  const match = value.match(
    /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/,
  );
  if (!match) return null;
  const [, d, h, m, s] = match;
  return Math.round(
    Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0),
  );
}

async function youTubeFromApi(
  ids: string[],
  key: string,
): Promise<Map<string, number>> {
  const found = new Map<string, number>();
  for (let i = 0; i < ids.length; i += API_BATCH) {
    const url = new URL('https://www.googleapis.com/youtube/v3/videos');
    url.searchParams.set('part', 'contentDetails');
    url.searchParams.set('id', ids.slice(i, i + API_BATCH).join(','));
    const res = await fetch(url, {
      // Header, not query, so the key stays out of logged URLs.
      headers: { 'X-Goog-Api-Key': key },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`YouTube API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      items?: { id?: string; contentDetails?: { duration?: string } }[];
    };
    for (const item of data.items ?? []) {
      const seconds = parseIsoDuration(item.contentDetails?.duration ?? '');
      // P0D = upcoming or live; leave it for a later try.
      if (item.id && seconds) found.set(item.id, seconds);
    }
  }
  return found;
}

async function youTubeFromPage(id: string): Promise<number | null> {
  const res = await fetch(`https://www.youtube.com/watch?v=${id}&hl=en`, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      'Accept-Language': 'en',
      // Skips the EU cookie consent page servers in Europe get redirected to.
      Cookie: 'SOCS=CAI; CONSENT=YES+',
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) return null;
  const html = await res.text();
  const length = html.match(/"lengthSeconds":"(\d+)"/)?.[1];
  if (length && Number(length) > 0) return Number(length);
  const iso = html.match(/itemprop="duration"\s+content="([^"]+)"/)?.[1];
  const seconds = iso ? parseIsoDuration(iso) : null;
  return seconds || null;
}

async function vimeoFromOembed(url: string): Promise<number | null> {
  const oembed = new URL('https://vimeo.com/api/oembed.json');
  oembed.searchParams.set('url', url);
  const res = await fetch(oembed, {
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { duration?: unknown };
  return typeof data.duration === 'number' && data.duration > 0
    ? Math.round(data.duration)
    : null;
}

async function saveResults(
  checkedIds: string[],
  lengths: Map<string, number>,
): Promise<void> {
  if (checkedIds.length === 0) return;
  await dbQuery(
    `UPDATE reader.entries e SET
       media_seconds = x.seconds,
       media_checked_at = now(),
       media_attempts = e.media_attempts + 1
     FROM jsonb_to_recordset($1::jsonb) AS x(id bigint, seconds integer)
     WHERE e.id = x.id`,
    [
      JSON.stringify(
        checkedIds.map((id) => ({ id: Number(id), seconds: lengths.get(id) ?? null })),
      ),
    ],
  );
}

/** One pass over posts still missing a length, all accounts. */
export async function resolveVideoLengths(): Promise<number> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim() ?? '';
  const rows = await dbQuery<Row>(
    `SELECT e.id, e.url FROM reader.entries e
     WHERE e.media_seconds IS NULL
       AND e.media_attempts < $1
       AND (e.media_checked_at IS NULL
            OR e.media_checked_at < now() - $2::interval)
       AND ${VIDEO_URL_SQL}
     ORDER BY e.media_checked_at NULLS FIRST, e.published_at DESC
     LIMIT $3`,
    [MAX_ATTEMPTS, RETRY_AFTER, apiKey ? API_ROWS_PER_RUN : PAGE_ROWS_PER_RUN],
  );
  if (rows.length === 0) return 0;

  // Entry id -> seconds. Several users can follow the same channel, so each
  // video is looked up once.
  const lengths = new Map<string, number>();
  const checked: string[] = [];
  const byVideo = new Map<string, string[]>();
  for (const row of rows) {
    const videoId = extractYouTubeVideoId(row.url);
    if (videoId) {
      byVideo.set(videoId, [...(byVideo.get(videoId) ?? []), row.id]);
      continue;
    }
    // Vimeo (and URLs the pattern matched but aren't a single video).
    const seconds = /vimeo\.com\//i.test(row.url)
      ? await vimeoFromOembed(row.url).catch(() => null)
      : null;
    if (seconds) lengths.set(row.id, seconds);
    checked.push(row.id);
  }

  const videoIds = [...byVideo.keys()];
  if (apiKey) {
    const found = await youTubeFromApi(videoIds, apiKey);
    for (const [videoId, entryIds] of byVideo) {
      const seconds = found.get(videoId);
      for (const entryId of entryIds) {
        if (seconds) lengths.set(entryId, seconds);
        checked.push(entryId);
      }
    }
  } else {
    for (const [index, [videoId, entryIds]] of [...byVideo].entries()) {
      if (index > 0) await sleep(PAGE_DELAY_MS);
      const seconds = await youTubeFromPage(videoId).catch(() => null);
      for (const entryId of entryIds) {
        if (seconds) lengths.set(entryId, seconds);
        checked.push(entryId);
      }
    }
  }

  await saveResults(checked, lengths);
  const filled = [...lengths.keys()].length;
  if (filled < checked.length) {
    console.warn(
      `Video lengths: ${filled}/${checked.length} found` +
        (apiKey ? '' : ' (no YOUTUBE_API_KEY; YouTube may block page fetches)'),
    );
  }
  return filled;
}
