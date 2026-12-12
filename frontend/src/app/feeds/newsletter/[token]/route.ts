import 'server-only';

import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { newsletterAtom } from '@/lib/newsletterEmail/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ token: string }> };

/**
 * GET /feeds/newsletter/<token>: the Atom feed of one newsletter sender.
 * Public on purpose (Miniflux has no session); the token is the secret.
 * Its posts are the emails that sender sent to the user's address.
 */
export async function GET(request: Request, context: RouteContext) {
  const { token } = await context.params;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) {
    return new NextResponse('Not found', { status: 404 });
  }
  const xml = await newsletterAtom(token);
  if (xml === null) return new NextResponse('Not found', { status: 404 });

  const etag = `"${createHash('sha1').update(xml).digest('base64url')}"`;
  const headers = {
    'Content-Type': 'application/atom+xml; charset=utf-8',
    ETag: etag,
    'Cache-Control': 'private, max-age=3600',
    'X-Robots-Tag': 'noindex',
  };
  if (request.headers.get('if-none-match') === etag) {
    return new NextResponse(null, { status: 304, headers });
  }
  return new NextResponse(xml, { status: 200, headers });
}
