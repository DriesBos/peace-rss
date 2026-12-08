import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import { requireMinifluxToken } from '@/lib/minifluxAuth';
import { mfFetchUser } from '@/lib/miniflux';
import { stripTrackingParams } from '@/lib/cleanUrl';
import { statsFromDates, type FeedStats } from '@/lib/feedStats';
import { ensureAccount } from '@/lib/reader/account';
import { syncUser } from '@/lib/reader/sync';
import {
  countWebFeeds,
  deleteWebFeedById,
  findDuplicateWebFeed,
  insertWebFeed,
  isAnyRule,
  MAX_WEB_FEEDS_PER_USER,
  primeWebFeed,
  setWebFeedMinifluxId,
  webFeedUrl,
} from '@/lib/webFeed/service';

export const runtime = 'nodejs';

/** Items left unread when a web feed starts; older ones arrive read. */
const UNREAD_AT_START = 3;

/**
 * POST /api/web-feeds { page_url, rule, title }: follow a page that has no
 * feed. Stores the rule, makes the first items, then subscribes Miniflux to
 * our /feeds/web/<token>. Answers like /api/feeds/create.
 */
export async function POST(request: NextRequest) {
  const authResult = await requireMinifluxToken();
  if (!authResult.ok) return authResult.response;
  const { token, userId } = authResult;

  const body = (await request.json().catch(() => null)) as {
    page_url?: unknown;
    rule?: unknown;
    title?: unknown;
  } | null;
  const pageUrl = typeof body?.page_url === 'string' ? stripTrackingParams(body.page_url) : '';
  const rule = body?.rule;
  const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 200) : '';
  if (!pageUrl || !isAnyRule(rule)) {
    return NextResponse.json({ error: 'page_url and a valid rule are required' }, { status: 400 });
  }

  if ((await countWebFeeds(userId)) >= MAX_WEB_FEEDS_PER_USER) {
    return NextResponse.json(
      { error: `You can follow up to ${MAX_WEB_FEEDS_PER_USER} sites without a feed. Delete one to add another.` },
      { status: 422 },
    );
  }
  if (await findDuplicateWebFeed(userId, pageUrl, rule)) {
    return NextResponse.json({ error: "You're already following this." }, { status: 409 });
  }

  const webFeed = await insertWebFeed({ userId, pageUrl, title, rule });
  try {
    const hasItems = await primeWebFeed(webFeed.id);
    if (!hasItems) {
      await deleteWebFeedById(webFeed.id);
      return NextResponse.json(
        { error: "Couldn't read anything to follow on this page. Try another page on the site." },
        { status: 422 },
      );
    }

    const created = await mfFetchUser<{ feed_id?: number; id?: number }>(token, '/v1/feeds', {
      method: 'POST',
      body: JSON.stringify({ feed_url: webFeedUrl(webFeed.token) }),
    });
    const feedId = Number(created.feed_id ?? created.id);
    if (Number.isInteger(feedId)) await setWebFeedMinifluxId(webFeed.id, feedId);

    // A list arrives whole (34 works at once): keep only the newest few
    // unread so the list isn't flooded; the rest are there, already read.
    if (Number.isInteger(feedId)) {
      try {
        const initial = await mfFetchUser<{ entries?: Array<{ id: number }> }>(
          token,
          `/v1/feeds/${feedId}/entries?order=published_at&direction=desc&limit=250`,
        );
        const older = (initial.entries ?? []).slice(UNREAD_AT_START).map((entry) => entry.id);
        if (older.length > 0) {
          await mfFetchUser(token, '/v1/entries', {
            method: 'PUT',
            body: JSON.stringify({ entry_ids: older, status: 'read' }),
          });
        }
      } catch (markErr) {
        console.error('[web-feed] marking the first items read failed', markErr);
      }
    }

    try {
      await ensureAccount(userId, token);
      await syncUser({ userId, token });
    } catch (mirrorErr) {
      console.error('[web-feed] mirror failed', mirrorErr);
    }

    let stats: FeedStats = { last_post_at: null, posts_per_week: null };
    try {
      const recent = await mfFetchUser<{ entries?: Array<{ published_at?: string }> }>(
        token,
        `/v1/feeds/${feedId}/entries?order=published_at&direction=desc&limit=30`,
      );
      stats = statsFromDates((recent.entries ?? []).map((entry) => entry.published_at));
    } catch {
      // Cosmetic.
    }

    return NextResponse.json({
      feed_id: feedId,
      title,
      feed_url: pageUrl,
      ...stats,
    });
  } catch (err) {
    console.error('[web-feed] create failed', err);
    await deleteWebFeedById(webFeed.id).catch(() => {});
    return NextResponse.json(
      { error: "Couldn't set up this web feed. Try again later." },
      { status: 500 },
    );
  }
}
