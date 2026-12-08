import 'server-only';
import { apiCopy } from '@/content/api';

import { NextRequest, NextResponse } from 'next/server';
import { requireMinifluxToken } from '@/lib/minifluxAuth';
import { stripTrackingParams } from '@/lib/cleanUrl';
import { detectWebFeed, WebFeedError } from '@/lib/webFeed/service';

export const runtime = 'nodejs';

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, number[]>();

function rateLimited(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(userId, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

/**
 * POST /api/web-feeds/detect { url }: what Komorebi can follow on a page
 * that has no feed (lists of links, the site's own data, or changes).
 */
export async function POST(request: NextRequest) {
  const authResult = await requireMinifluxToken();
  if (!authResult.ok) return authResult.response;
  if (rateLimited(authResult.userId)) {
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
