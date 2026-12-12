import 'server-only';
import { apiCopy } from '@/content/api';

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { ApplePodcastsBusyError, searchApplePodcasts } from '@/lib/applePodcasts';

export const runtime = 'nodejs';

/**
 * GET /api/podcasts/search?q=name: podcasts matching a name, from Apple's
 * directory, each with its RSS feed. Add feed > Podcast subscribes to the
 * picked feed through the normal /api/feeds/create flow.
 */
export async function GET(request: NextRequest) {
  if (!(await getSession())) {
    return NextResponse.json({ error: apiCopy.generic.unauthorized }, { status: 401 });
  }
  const q = request.nextUrl.searchParams.get('q') ?? '';
  try {
    const results = await searchApplePodcasts(q);
    return NextResponse.json({ results }, { headers: { 'Cache-Control': 'private, max-age=600' } });
  } catch (err) {
    if (err instanceof ApplePodcastsBusyError) {
      return NextResponse.json({ error: apiCopy.podcasts.busy }, { status: 429 });
    }
    console.error('[apple-podcasts] search failed', err);
    return NextResponse.json({ error: apiCopy.podcasts.searchFailed }, { status: 502 });
  }
}
