import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';
import { Resend } from 'resend';
import type { InboundEmail } from './types';

/**
 * Everything Resend-specific about receiving mail lives here, so another
 * provider (Cloudflare Email Routing) only needs a file like this one.
 *
 * Resend's `email.received` webhook carries metadata only (no body); the
 * HTML and text come from GET /emails/receiving/{id} with RESEND_API_KEY.
 */

/** What the webhook tells us before we fetch the body. */
export type InboundNotice = {
  emailId: string;
  to: string[];
  /** Raw From header, e.g. `Acme <news@acme.com>`. */
  from: string;
};

const TOLERANCE_SECONDS = 5 * 60;

/**
 * Checks the Svix-style signature Resend puts on webhooks:
 * HMAC-SHA256 of `${svix-id}.${svix-timestamp}.${body}` with the base64 key
 * after `whsec_`, sent as `v1,<base64>` (space-separated when rotating).
 */
export function verifyResendWebhook(rawBody: string, headers: Headers): boolean {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return false;
  const id = headers.get('svix-id');
  const timestamp = headers.get('svix-timestamp');
  const signatures = headers.get('svix-signature');
  if (!id || !timestamp || !signatures) return false;

  const sentAt = Number(timestamp);
  if (!Number.isFinite(sentAt) || Math.abs(Date.now() / 1000 - sentAt) > TOLERANCE_SECONDS) {
    return false;
  }

  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest();
  return signatures.split(' ').some((entry) => {
    const [version, signature] = entry.split(',');
    if (version !== 'v1' || !signature) return false;
    const given = Buffer.from(signature, 'base64');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/** The `email.received` event, or null for any other event. */
export function parseResendEvent(rawBody: string): InboundNotice | null {
  let event: unknown;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return null;
  }
  const { type, data } = (event ?? {}) as {
    type?: unknown;
    data?: { email_id?: unknown; to?: unknown; received_for?: unknown; from?: unknown };
  };
  if (type !== 'email.received' || typeof data?.email_id !== 'string') return null;
  const strings = (value: unknown) =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  return {
    emailId: data.email_id,
    // received_for holds the original address when mail was forwarded.
    to: [...strings(data.to), ...strings(data.received_for)],
    from: typeof data.from === 'string' ? data.from : '',
  };
}

let client: Resend | null = null;

/** The full message, normalized. Throws when Resend can't be reached. */
export async function fetchResendEmail(emailId: string): Promise<InboundEmail> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('RESEND_API_KEY is not set');
  client ??= new Resend(apiKey);
  // `cid` keeps inline images as cid: references instead of base64 data
  // URIs; we drop those and keep remote images only.
  const { data, error } = await client.emails.receiving.get(emailId, { html_format: 'cid' });
  if (error || !data) throw new Error(`Resend receiving.get failed: ${error?.message ?? 'no data'}`);

  const from = parseFrom(data.headers?.from || data.from);
  return {
    to: [...(data.to ?? []), ...(data.received_for ?? [])],
    fromAddress: from.address,
    fromName: from.name,
    subject: data.subject ?? '',
    html: data.html,
    text: data.text,
    messageId: data.message_id || data.id,
    date: new Date(data.created_at),
  };
}

/** `"Acme News" <news@acme.com>` → name and lowercased address. */
export function parseFrom(header: string): { name: string; address: string } {
  const match = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(header);
  const address = (match?.[2] ?? header).trim().toLowerCase();
  const name = (match?.[1] ?? '').trim();
  return { name, address };
}
