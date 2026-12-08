import { NextResponse } from 'next/server';
import { apiCopy } from '@/content/api';
import { emailCopy } from '@/content/emails';
import { getSession } from '@/lib/auth';
import { sendFeedbackEmail } from '@/lib/authEmail';
import { FEEDBACK_EMAIL, FEEDBACK_MAX, FEEDBACK_MIN } from '@/lib/feedback';

const D = emailCopy.feedback.details;

export const dynamic = 'force-dynamic';

/** Public, so keep a small per-IP limit: 5 messages an hour. */
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map<string, number[]>();

function clientIp(request: Request): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  );
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

const error = (message: string, status: number) => NextResponse.json({ error: message }, { status });

/**
 * { email, message, source, website } → 204. Emails the message to the
 * operator (Reply-To: the sender); nothing is stored. `website` is a
 * honeypot: people leave it empty, bots fill it in and get a quiet 204.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (typeof body?.website === 'string' && body.website) return new NextResponse(null, { status: 204 });
  if (rateLimited(clientIp(request))) {
    return error(apiCopy.feedback.rateLimited, 429);
  }

  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  const source = body?.source === 'app' ? 'app' : 'landing';
  if (email.length > 254 || !FEEDBACK_EMAIL.test(email)) return error(apiCopy.generic.enterValidEmail, 400);
  if (message.length < FEEDBACK_MIN) return error(apiCopy.feedback.writeMore, 400);
  if (message.length > FEEDBACK_MAX) return error(apiCopy.feedback.tooLong(FEEDBACK_MAX), 400);

  const session = await getSession().catch(() => null);
  const details = [
    D.from(email),
    source === 'app' ? D.sentFromApp : D.sentFromLanding,
    session ? D.signedIn(session.user.id, session.user.email) : D.signedOut,
    D.browser(request.headers.get('user-agent') ?? D.unknown),
  ];

  try {
    const result = await sendFeedbackEmail({ from: email, message, details });
    if (result === 'unconfigured' && process.env.NODE_ENV === 'production') {
      return error(apiCopy.feedback.notSetUp, 503);
    }
  } catch {
    return error(apiCopy.feedback.notSent, 502);
  }
  return new NextResponse(null, { status: 204 });
}
