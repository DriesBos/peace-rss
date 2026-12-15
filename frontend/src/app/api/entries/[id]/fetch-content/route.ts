import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/apiErrors';
import { MinifluxApiError, mfFetchUser } from '@/lib/miniflux';
import { scraperRulesForUrl } from '@/lib/siteScraperRules';
import { getReaderContext } from '@/lib/reader/account';
import { parseId } from '@/lib/reader/http';
import { getEntry } from '@/lib/reader/queries';
import { type MinifluxEntry, upsertEntries } from '@/lib/reader/sync';

export const runtime = 'nodejs';

// Next.js (v16) Route Handler typing: params may be Promise-wrapped.
type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/entries/[id]/fetch-content
 * Fetch original article content for an entry
 */
export async function POST(_request: NextRequest, context: Ctx) {
  try {
    const { userId, token } = await getReaderContext();
    const entryId = parseId((await context.params).id, 'entry id');

    await ensureSiteScraperRules(token, await getEntry(userId, entryId));

    // Miniflux downloads the original page and stores it on the entry.
    // Many sites refuse scrapers (Cloudflare challenges, paywalls, 403s).
    // That is expected, not a server fault: answer 200 with ok:false so the
    // reader keeps the feed's own content, and log one short line.
    try {
      await mfFetchUser<unknown>(
        token,
        `/v1/entries/${entryId}/fetch-content?update_content=true`,
        { method: 'GET' },
      );
    } catch (err) {
      if (!(err instanceof MinifluxApiError)) throw err;
      const reason = describeFetchFailure(err.body);
      console.warn(
        `fetch-content: entry ${entryId} not fetched (${err.publicStatus}): ${reason}`,
      );
      return NextResponse.json({ ok: false, reason });
    }

    // Re-read the whole entry so our copy (and its automatic tags,
    // thumbnail and preview) follow the new content.
    const fresh = await mfFetchUser<MinifluxEntry>(
      token,
      `/v1/entries/${entryId}`,
    );
    await upsertEntries(userId, [fresh]);
    const entry = await getEntry(userId, entryId);

    return NextResponse.json({
      ok: true,
      content: entry?.content ?? fresh.content ?? '',
      preview: entry?.preview,
      thumbnail_url: entry?.thumbnail_url,
      reading_time: entry?.reading_time ?? fresh.reading_time,
      tag_ids: entry?.tag_ids,
    });
  } catch (err) {
    return apiErrorResponse(err, 'Failed to fetch entry content');
  }
}

/**
 * Feeds added before a site got a rule in lib/siteScraperRules don't have it
 * yet: set it on the feed the first time one of its articles is opened, so
 * this fetch (and every later one) uses it. Feeds with rules of their own
 * are left alone. Failing here only means the old extraction is used.
 */
async function ensureSiteScraperRules(
  token: string,
  entry: { feed_id: number; url: string } | null,
): Promise<void> {
  const rules = scraperRulesForUrl(entry?.url);
  if (!entry || !rules) return;
  try {
    const feed = await mfFetchUser<{ scraper_rules?: string }>(
      token,
      `/v1/feeds/${entry.feed_id}`,
    );
    if (feed.scraper_rules?.trim()) return;
    await mfFetchUser(token, `/v1/feeds/${entry.feed_id}`, {
      method: 'PUT',
      body: JSON.stringify({ scraper_rules: rules }),
    });
  } catch (err) {
    console.warn(
      `fetch-content: could not set scraper rules on feed ${entry.feed_id}:`,
      err instanceof Error ? err.message : err,
    );
  }
}

function describeFetchFailure(body: string): string {
  try {
    const parsed = JSON.parse(body) as { error_message?: unknown };
    if (typeof parsed.error_message === 'string' && parsed.error_message) {
      return parsed.error_message;
    }
  } catch {
    // Not JSON; fall through to the raw text.
  }
  return body.trim().slice(0, 200) || 'unknown error';
}
