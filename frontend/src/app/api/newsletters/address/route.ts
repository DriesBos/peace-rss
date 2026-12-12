import 'server-only';
import { apiCopy } from '@/content/api';

import { NextResponse } from 'next/server';
import { apiErrorResponse, PublicApiError } from '@/lib/apiErrors';
import { getSession } from '@/lib/auth';
import {
  getOrCreateNewsletterAddress,
  rotateNewsletterAddress,
} from '@/lib/newsletterEmail/address';

export const runtime = 'nodejs';

async function requireUserId(): Promise<string> {
  const session = await getSession();
  if (!session) throw new PublicApiError(apiCopy.generic.unauthorized, 401);
  return session.user.id;
}

/** GET /api/newsletters/address: the user's newsletter address (made on first call). */
export async function GET() {
  try {
    return NextResponse.json(
      { address: await getOrCreateNewsletterAddress(await requireUserId()) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return apiErrorResponse(err, 'Failed to read newsletter address');
  }
}

/** POST /api/newsletters/address: a new address; mail to the old one is dropped. */
export async function POST() {
  try {
    return NextResponse.json(
      { address: await rotateNewsletterAddress(await requireUserId()) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return apiErrorResponse(err, 'Failed to make a newsletter address');
  }
}
