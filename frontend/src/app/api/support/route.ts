import { NextResponse } from 'next/server';
import { apiCopy } from '@/content/api';
import { apiErrorResponse, PublicApiError } from '@/lib/apiErrors';
import {
  createSupportCheckout,
  createSupportPaymentIntent,
  stripePublishableKey,
} from '@/lib/stripeServer';
import { formatSupport, isSupportCurrency, SUPPORT_CURRENCIES, supportAmount } from '@/lib/support';

export const dynamic = 'force-dynamic';

/** Public (signed-out visitors can donate too), so keep a small per-IP limit. */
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

/** The public site origin, so Checkout returns to komorebi-reader.com (not the container's host). */
function siteOrigin(request: Request): string {
  const configured = process.env.BETTER_AUTH_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // fall through
    }
  }
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const proto = request.headers.get('x-forwarded-proto') ?? 'https';
  return host ? `${proto}://${host}` : new URL(request.url).origin;
}

/** Where a cancelled Checkout goes back to: a same-site path only. */
const safePath = (value: unknown) =>
  typeof value === 'string' && /^\/[\w\-/]*$/.test(value) && !value.startsWith('//')
    ? value
    : '/support';

/** The publishable key, or null when Stripe isn't configured (forms say so). */
export function GET() {
  return NextResponse.json({ publishableKey: stripePublishableKey() });
}

/**
 * { amount, currency, method: 'wallet' } → { clientSecret } for the Apple Pay /
 * Google Pay sheet; { amount, currency, method: 'checkout', path } → { url } of
 * Stripe's hosted Checkout page. Amounts are whole units (¥1500, €7.50).
 */
export async function POST(request: Request) {
  try {
    if (rateLimited(request)) {
      throw new PublicApiError(apiCopy.generic.tooManyTries, 429);
    }
    const body = (await request.json().catch(() => null)) as {
      amount?: unknown;
      currency?: unknown;
      method?: unknown;
      path?: unknown;
    } | null;
    const currency = body?.currency ?? 'eur';
    if (!isSupportCurrency(currency)) {
      throw new PublicApiError(apiCopy.support.startFailed, 400);
    }
    const amount = supportAmount(body?.amount, currency);
    if (amount === null) {
      const { min, max } = SUPPORT_CURRENCIES[currency];
      throw new PublicApiError(
        apiCopy.support.chooseAmount(formatSupport(min, currency), formatSupport(max, currency)),
        400,
      );
    }

    if (body?.method === 'checkout') {
      const url = await createSupportCheckout(
        amount,
        currency,
        siteOrigin(request),
        safePath(body.path),
      );
      return NextResponse.json({ url });
    }
    return NextResponse.json({ clientSecret: await createSupportPaymentIntent(amount, currency) });
  } catch (err) {
    return apiErrorResponse(err, 'POST /api/support', apiCopy.support.startFailed);
  }
}
