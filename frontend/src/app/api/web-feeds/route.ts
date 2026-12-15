import 'server-only';
import { apiCopy } from '@/content/api';

import { NextRequest, NextResponse } from 'next/server';
import { requireMinifluxToken } from '@/lib/minifluxAuth';
import { stripTrackingParams } from '@/lib/cleanUrl';
import { isAnyRule, WebFeedError } from '@/lib/webFeed/service';
import { followWebFeed } from '@/lib/webFeed/follow';

export const runtime = 'nodejs';

/**
 * POST /api/web-feeds { page_url, rule, title }: follow a page that has no
 * feed (see lib/webFeed/follow.ts). Answers like /api/feeds/create.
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
    return NextResponse.json({ error: apiCopy.webFeeds.ruleRequired }, { status: 400 });
  }

  try {
    return NextResponse.json(await followWebFeed({ userId, token, pageUrl, rule, title }));
  } catch (err) {
    if (err instanceof WebFeedError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('[web-feed] create failed', err);
    return NextResponse.json({ error: apiCopy.webFeeds.setupFailed }, { status: 500 });
  }
}
