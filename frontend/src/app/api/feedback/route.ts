import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { sendFeedbackEmail } from '@/lib/authEmail';
import { FEEDBACK_EMAIL, FEEDBACK_MAX, FEEDBACK_MIN } from '@/lib/feedback';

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
    return error('You’ve sent a few messages already. Try again in an hour.', 429);
  }

  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  const source = body?.source === 'app' ? 'app' : 'landing';
  if (email.length > 254 || !FEEDBACK_EMAIL.test(email)) return error('Enter a valid email address.', 400);
  if (message.length < FEEDBACK_MIN) return error('Write a little more.', 400);
  if (message.length > FEEDBACK_MAX) return error(`Keep it under ${FEEDBACK_MAX} characters.`, 400);

  const session = await getSession().catch(() => null);
  const details = [
    `From: ${email}`,
    `Sent from: ${source === 'app' ? 'the app (Menu > Info)' : 'the landing page'}`,
    `Signed in: ${session ? `yes, user ${session.user.id} (${session.user.email})` : 'no'}`,
    `Browser: ${request.headers.get('user-agent') ?? 'unknown'}`,
  ];

  try {
    const result = await sendFeedbackEmail({ from: email, message, details });
    if (result === 'unconfigured' && process.env.NODE_ENV === 'production') {
      return error('Feedback isn’t set up yet. Email hello@driesbos.com instead.', 503);
    }
  } catch {
    return error('Your message didn’t send. Try again in a moment.', 502);
  }
  return new NextResponse(null, { status: 204 });
}
