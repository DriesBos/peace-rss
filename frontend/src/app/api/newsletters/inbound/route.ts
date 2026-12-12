import 'server-only';

import { NextResponse } from 'next/server';
import { userIdForRecipient } from '@/lib/newsletterEmail/address';
import {
  fetchResendEmail,
  parseFrom,
  parseResendEvent,
  verifyResendWebhook,
} from '@/lib/newsletterEmail/resendInbound';
import {
  emailsInLastHour,
  isSenderBlocked,
  MAX_EMAILS_PER_HOUR,
  receiveNewsletterEmail,
} from '@/lib/newsletterEmail/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Webhook events are small; the email body is fetched separately. */
const MAX_EVENT_BYTES = 256 * 1024;

const ok = () => NextResponse.json({ ok: true });

/**
 * POST /api/newsletters/inbound: Resend's `email.received` webhook.
 * No session: only a valid signature (RESEND_WEBHOOK_SECRET) gets in.
 * Mail we don't want (unknown address, blocked sender, over the hourly
 * limit) still answers 200 so Resend doesn't retry it. Failures answer
 * 500, and Resend's retry is safe: emails are stored once per Message-ID.
 */
export async function POST(request: Request) {
  if (!process.env.RESEND_WEBHOOK_SECRET) {
    console.error('[newsletter-email] RESEND_WEBHOOK_SECRET is not set');
    return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  }
  const rawBody = await request.text();
  if (rawBody.length > MAX_EVENT_BYTES) {
    return NextResponse.json({ error: 'Too large' }, { status: 413 });
  }
  if (!verifyResendWebhook(rawBody, request.headers)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  const notice = parseResendEvent(rawBody);
  if (!notice) return ok();

  try {
    let userId: string | null = null;
    for (const recipient of notice.to) {
      userId = await userIdForRecipient(recipient);
      if (userId) break;
    }
    if (!userId) return ok();

    // Cheap checks before fetching the body from Resend.
    const sender = parseFrom(notice.from).address;
    if (sender && (await isSenderBlocked(userId, sender))) return ok();
    if ((await emailsInLastHour(userId)) >= MAX_EMAILS_PER_HOUR) {
      console.warn('[newsletter-email] hourly limit reached, dropping', { userId });
      return ok();
    }

    const email = await fetchResendEmail(notice.emailId);
    await receiveNewsletterEmail(userId, email);
    return ok();
  } catch (err) {
    console.error('[newsletter-email] inbound failed', err);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
