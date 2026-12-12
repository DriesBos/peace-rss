import 'server-only';

import { NextResponse, type NextRequest } from 'next/server';
import { getSession } from '@/lib/auth';

export const runtime = 'nodejs';

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const DAY_SECONDS = 60 * 60 * 24;

/**
 * GET /api/youtube/title?id=<videoId>: the video's title from YouTube's
 * oEmbed, for the poster caption in articles. Server-side so the browser
 * makes no request to YouTube before the reader taps play. Signed-in only;
 * cached for a day. `{ title: null }` when YouTube doesn't answer.
 */
export async function GET(request: NextRequest) {
  if (!(await getSession())) {
    return NextResponse.json({ title: null }, { status: 401 });
  }
  const id = request.nextUrl.searchParams.get('id') ?? '';
  if (!VIDEO_ID_RE.test(id)) {
    return NextResponse.json({ title: null }, { status: 400 });
  }

  const oembed = new URL('https://www.youtube.com/oembed');
  oembed.searchParams.set('url', `https://www.youtube.com/watch?v=${id}`);
  oembed.searchParams.set('format', 'json');

  try {
    const res = await fetch(oembed, {
      next: { revalidate: DAY_SECONDS },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return NextResponse.json({ title: null });
    const data = (await res.json()) as { title?: unknown };
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    return NextResponse.json(
      { title: title || null },
      { headers: { 'Cache-Control': `private, max-age=${DAY_SECONDS}` } },
    );
  } catch {
    return NextResponse.json({ title: null });
  }
}
