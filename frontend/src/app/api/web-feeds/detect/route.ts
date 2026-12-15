import 'server-only';
import { apiCopy } from '@/content/api';

import { NextRequest, NextResponse } from 'next/server';
import { requireMinifluxToken } from '@/lib/minifluxAuth';
import { stripTrackingParams } from '@/lib/cleanUrl';
import { detectWebFeed, WebFeedError } from '@/lib/webFeed/service';
import { webFeedDetectLimited } from '@/lib/webFeed/follow';

export const runtime = 'nodejs';

/**
 * POST /api/web-feeds/detect { url }: what Komorebi can follow on a page
 * that has no feed (lists of links, the site's own data, or changes).
 */
export async function POST(request: NextRequest) {
  const authResult = await requireMinifluxToken();
  if (!authResult.ok) return authResult.response;
  if (webFeedDetectLimited(authResult.userId)) {
    return NextResponse.json({ error: apiCopy.generic.tooManyTries }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
  const url = typeof body?.url === 'string' ? stripTrackingParams(body.url) : '';
  if (!url) return NextResponse.json({ error: apiCopy.webFeeds.urlRequired }, { status: 400 });

  try {
    return NextResponse.json(await detectWebFeed(url));
  } catch (err) {
    if (err instanceof WebFeedError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('[web-feed] detect failed', err);
    return NextResponse.json({ error: apiCopy.webFeeds.readFailed }, { status: 500 });
  }
}
