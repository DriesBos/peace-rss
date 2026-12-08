import { NextResponse } from 'next/server';
import { apiCopy } from '@/content/api';
import { apiErrorResponse, PublicApiError } from '@/lib/apiErrors';
import { createSupportPaymentIntent, stripePublishableKey } from '@/lib/stripeServer';
import { SUPPORT_MAX, SUPPORT_MIN, supportCents } from '@/lib/support';

export const dynamic = 'force-dynamic';

/** Public (signed-out visitors can support too), so keep a small per-IP limit. */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, number[]>();

function rateLimited(request: Request): boolean {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

/** The publishable key, or null when Stripe isn't configured (forms say so). */
export function GET() {
  return NextResponse.json({ publishableKey: stripePublishableKey() });
}

/** { amount: euros } → { clientSecret } for the Apple Pay / Google Pay sheet */
export async function POST(request: Request) {
  try {
    if (rateLimited(request)) {
      throw new PublicApiError(apiCopy.generic.tooManyTries, 429);
    }
    const body = (await request.json().catch(() => null)) as {
      amount?: unknown;
    } | null;
    const cents =
      typeof body?.amount === 'number' || typeof body?.amount === 'string'
        ? supportCents(body.amount)
        : null;
    if (cents === null) {
      throw new PublicApiError(apiCopy.support.chooseAmount(SUPPORT_MIN, SUPPORT_MAX), 400);
    }

    return NextResponse.json({ clientSecret: await createSupportPaymentIntent(cents) });
  } catch (err) {
    return apiErrorResponse(err, 'POST /api/support', apiCopy.support.startFailed);
  }
}
