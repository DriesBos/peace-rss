import 'server-only';

import { PublicApiError } from '@/lib/apiErrors';
import { toStripeAmount, type SupportCurrency } from '@/lib/support';

/**
 * Minimal Stripe REST client (no SDK): the donation flow needs two calls.
 * Keys come from STRIPE_SECRET_KEY / STRIPE_PUBLISHABLE_KEY; use test keys
 * (sk_test_, pk_test_) locally and live keys only in the VPS .env.
 */
const STRIPE_API = 'https://api.stripe.com/v1';
// Pinned so a Dashboard upgrade can't change responses; matches Stripe.js (lib/stripeJs.ts).
const STRIPE_VERSION = '2026-11-18.endive';

export function stripePublishableKey(): string | null {
  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  const publishable = process.env.STRIPE_PUBLISHABLE_KEY?.trim();
  return secret && publishable ? publishable : null;
}

type StripeErrorBody = { error?: { message?: string } };

async function stripePost<T>(path: string, params: Record<string, string>): Promise<T> {
  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secret) throw new PublicApiError('Support is not set up yet.', 503);

  const headers = {
    Authorization: `Bearer ${secret}`,
    'Content-Type': 'application/x-www-form-urlencoded',
    'Stripe-Version': STRIPE_VERSION,
    // Same key on the retry below, so a lost response can't create a second payment.
    'Idempotency-Key': crypto.randomUUID(),
  };
  const send = () =>
    fetch(`${STRIPE_API}${path}`, {
      method: 'POST',
      headers,
      body: new URLSearchParams(params),
      cache: 'no-store',
    });

  // One retry on a network error or a 5xx, as Stripe's SDKs do.
  let res = await send().catch(() => null);
  if (!res || res.status >= 500) res = await send().catch(() => null);

  const data = res
    ? ((await res.json().catch(() => null)) as (T & StripeErrorBody) | null)
    : null;
  if (!res?.ok || !data) {
    console.error('Stripe request failed', path, res?.status, data?.error?.message);
    throw new PublicApiError('Payment could not be started. Try again.', 502);
  }
  return data;
}

const DESCRIPTION = 'Donation for Komorebi Reader';
const PROJECT = 'komorebi-reader';
// Card statements read "<account descriptor>* KOMOREBI", so tippers know which app.
const STATEMENT_SUFFIX = 'KOMOREBI';

/** For the Apple Pay / Google Pay buttons (Express Checkout Element). */
export async function createSupportPaymentIntent(amount: number, currency: SupportCurrency) {
  const intent = await stripePost<{ client_secret: string }>('/payment_intents', {
    amount: String(toStripeAmount(amount, currency)),
    currency,
    // Apple Pay and Google Pay pay as cards; nothing else is offered.
    // (Endive removed payment_method_types; this is its replacement.)
    'allowed_payment_method_types[0]': 'card',
    description: DESCRIPTION,
    statement_descriptor_suffix: STATEMENT_SUFFIX,
    'metadata[project]': PROJECT,
  });
  return intent.client_secret;
}

/**
 * The "Donate €10 →" button: Stripe's hosted Checkout page, which shows every
 * method turned on in the Dashboard (cards, Apple Pay, Google Pay…), then back
 * to /support (thanks) or to the page the visitor came from (cancel).
 * The live restricted key needs Checkout Sessions write for this.
 */
export async function createSupportCheckout(
  amount: number,
  currency: SupportCurrency,
  origin: string,
  returnPath: string,
) {
  const session = await stripePost<{ url: string }>('/checkout/sessions', {
    mode: 'payment',
    submit_type: 'donate',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': currency,
    'line_items[0][price_data][unit_amount]': String(toStripeAmount(amount, currency)),
    'line_items[0][price_data][product_data][name]': DESCRIPTION,
    'payment_intent_data[description]': DESCRIPTION,
    'payment_intent_data[statement_descriptor_suffix]': STATEMENT_SUFFIX,
    'payment_intent_data[metadata][project]': PROJECT,
    'metadata[project]': PROJECT,
    success_url: `${origin}/support?redirect_status=succeeded`,
    cancel_url: `${origin}${returnPath}`,
  });
  return session.url;
}
