import { NextResponse } from 'next/server';
import { apiCopy } from '@/content/api';
import { addNewsletterSignup } from '@/lib/newsletter';

export const dynamic = 'force-dynamic';

/** Public, so keep a small per-IP limit. */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 10;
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

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** { email } → 204. Confirmed later, when that address signs in. */
export async function POST(request: Request) {
  if (rateLimited(request)) return new NextResponse(null, { status: 429 });
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !EMAIL.test(email)) {
    return NextResponse.json({ error: apiCopy.generic.enterValidEmail }, { status: 400 });
  }
  try {
    await addNewsletterSignup(email);
  } catch (err) {
    console.error('[newsletter] signup failed', err);
    return new NextResponse(null, { status: 500 });
  }
  return new NextResponse(null, { status: 204 });
}
