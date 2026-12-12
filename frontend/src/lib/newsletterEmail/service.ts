import 'server-only';

import { randomBytes } from 'node:crypto';
import { authPool } from '@/lib/authDb';
import { mfFetchUser } from '@/lib/miniflux';
import { getMinifluxAccount } from '@/lib/minifluxAccount';
import { ensureAccount } from '@/lib/reader/account';
import { syncUser } from '@/lib/reader/sync';
import { htmlParagraphs, renderAtom, type AtomItem } from '@/lib/webFeed/atom';
import { webFeedBaseUrl } from '@/lib/webFeed/service';
import { sanitizeNewsletterHtml, textFromHtml, webVersionLink } from './sanitize';
import type { InboundEmail } from './types';

/**
 * Newsletters by email: each sender that writes to a user's address gets
 * its own Atom feed at /feeds/newsletter/<token>, and Miniflux follows it
 * like any other feed. See docs/NEWSLETTERS.md.
 */

/** Emails kept per sender; older ones are pruned on insert. */
export const MAX_ITEMS_PER_SENDER = 50;
/** Emails accepted per address per hour; the rest are dropped. */
export const MAX_EMAILS_PER_HOUR = 50;
/** Bigger HTML bodies fall back to their plain text. */
export const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_TEXT_CHARS = 200_000;

export const NEWSLETTER_EMAIL_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS newsletter_address (
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  local_part TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS newsletter_sender (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  address TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  token TEXT NOT NULL UNIQUE,
  miniflux_feed_id BIGINT,
  feed_claimed_at TIMESTAMPTZ,
  blocked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, address)
);
CREATE TABLE IF NOT EXISTS newsletter_item (
  id BIGSERIAL PRIMARY KEY,
  sender_id BIGINT NOT NULL REFERENCES newsletter_sender(id) ON DELETE CASCADE,
  message_id TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  html TEXT,
  text TEXT,
  link TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (sender_id, message_id)
);
CREATE INDEX IF NOT EXISTS newsletter_item_recent_idx ON newsletter_item (sender_id, received_at DESC)`;

type SenderRow = {
  id: string;
  user_id: string;
  address: string;
  name: string;
  token: string;
  miniflux_feed_id: string | null;
  blocked_at: Date | null;
};

export function newsletterFeedUrl(token: string): string {
  return `${webFeedBaseUrl()}/feeds/newsletter/${token}`;
}

/** The token at the end of one of our newsletter feed URLs, if it is one. */
export function newsletterTokenOf(feedUrl: string): string | null {
  return feedUrl.match(/\/feeds\/newsletter\/([A-Za-z0-9_-]{16,64})\/?$/)?.[1] ?? null;
}

/** True when the user unsubscribed from this sender's feed in the app. */
export async function isSenderBlocked(userId: string, fromAddress: string): Promise<boolean> {
  const { rows } = await authPool.query(
    `SELECT 1 FROM newsletter_sender WHERE user_id = $1 AND address = $2 AND blocked_at IS NOT NULL`,
    [userId, fromAddress.trim().toLowerCase()],
  );
  return rows.length > 0;
}

/** Emails stored for the user in the last hour (the rate limit). */
export async function emailsInLastHour(userId: string): Promise<number> {
  const { rows } = await authPool.query<{ n: string }>(
    `SELECT count(*) AS n FROM newsletter_item i
       JOIN newsletter_sender s ON s.id = i.sender_id
      WHERE s.user_id = $1 AND i.received_at > now() - interval '1 hour'`,
    [userId],
  );
  return Number(rows[0]?.n ?? 0);
}

function senderDomain(address: string): string {
  return address.slice(address.lastIndexOf('@') + 1);
}

async function upsertSender(userId: string, email: InboundEmail): Promise<SenderRow> {
  const name = email.fromName.slice(0, 200) || email.fromAddress;
  const { rows } = await authPool.query<SenderRow>(
    `INSERT INTO newsletter_sender (user_id, address, name, token)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, address) DO UPDATE SET name = EXCLUDED.name
     RETURNING id, user_id, address, name, token, miniflux_feed_id, blocked_at`,
    [userId, email.fromAddress, name, randomBytes(24).toString('base64url')],
  );
  return rows[0]!;
}

/** Stores the email (once per Message-ID) and prunes the sender's oldest. */
async function insertItem(senderId: string, email: InboundEmail): Promise<void> {
  let html: string | null = email.html && Buffer.byteLength(email.html) <= MAX_HTML_BYTES
    ? sanitizeNewsletterHtml(email.html)
    : null;
  if (html === '') html = null;
  const text = (email.text ?? (html ? textFromHtml(html) : '')).slice(0, MAX_TEXT_CHARS);
  const link = email.html ? webVersionLink(email.html) : null;
  await authPool.query(
    `INSERT INTO newsletter_item (sender_id, message_id, subject, html, text, link, received_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (sender_id, message_id) DO NOTHING`,
    [
      senderId,
      email.messageId.slice(0, 500),
      email.subject.slice(0, 500),
      html,
      text,
      link,
      Number.isNaN(email.date.getTime()) ? new Date() : email.date,
    ],
  );
  await authPool.query(
    `DELETE FROM newsletter_item WHERE sender_id = $1 AND id NOT IN (
       SELECT id FROM newsletter_item WHERE sender_id = $1
        ORDER BY received_at DESC LIMIT ${MAX_ITEMS_PER_SENDER})`,
    [senderId],
  );
}

/**
 * Subscribes Miniflux to the sender's feed the first time, or asks it to
 * read the feed now. Only one request creates the feed (feed_claimed_at),
 * however many emails from a new sender arrive at once.
 */
async function ensureMinifluxFeed(sender: SenderRow): Promise<void> {
  const account = await getMinifluxAccount(sender.user_id);
  if (!account) return;
  const { token } = account;

  if (sender.miniflux_feed_id) {
    await mfFetchUser(token, `/v1/feeds/${sender.miniflux_feed_id}/refresh`, { method: 'PUT' });
  } else {
    const { rowCount } = await authPool.query(
      `UPDATE newsletter_sender SET feed_claimed_at = now()
        WHERE id = $1 AND miniflux_feed_id IS NULL
          AND (feed_claimed_at IS NULL OR feed_claimed_at < now() - interval '5 minutes')`,
      [sender.id],
    );
    if (!rowCount) return;
    try {
      const created = await mfFetchUser<{ feed_id?: number; id?: number }>(token, '/v1/feeds', {
        method: 'POST',
        body: JSON.stringify({ feed_url: newsletterFeedUrl(sender.token) }),
      });
      const feedId = Number(created.feed_id ?? created.id);
      if (Number.isInteger(feedId)) {
        await authPool.query(`UPDATE newsletter_sender SET miniflux_feed_id = $2 WHERE id = $1`, [
          sender.id,
          feedId,
        ]);
      }
    } catch (err) {
      // Let the next email (or Resend's retry) try again.
      await authPool.query(`UPDATE newsletter_sender SET feed_claimed_at = NULL WHERE id = $1`, [sender.id]);
      throw err;
    }
  }

  try {
    await ensureAccount(sender.user_id, token);
    await syncUser({ userId: sender.user_id, token });
  } catch (err) {
    console.error('[newsletter-email] mirror failed', err);
  }
}

/** Files an email under its sender's feed. */
export async function receiveNewsletterEmail(userId: string, email: InboundEmail): Promise<void> {
  if (!email.fromAddress.includes('@')) return;
  const sender = await upsertSender(userId, email);
  if (sender.blocked_at) return;
  await insertItem(sender.id, email);
  await ensureMinifluxFeed(sender);
}

/**
 * When the user deletes a sender's feed, its emails go and later ones from
 * that sender are dropped (they should unsubscribe at the newsletter too).
 */
export async function blockNewsletterSenderForFeed(userId: string, feedUrl: string): Promise<void> {
  const token = newsletterTokenOf(feedUrl);
  if (!token) return;
  const { rows } = await authPool.query<{ id: string }>(
    `UPDATE newsletter_sender SET blocked_at = now(), miniflux_feed_id = NULL
      WHERE user_id = $1 AND token = $2 RETURNING id`,
    [userId, token],
  );
  if (rows[0]) await authPool.query(`DELETE FROM newsletter_item WHERE sender_id = $1`, [rows[0].id]);
}

/** The Atom document for /feeds/newsletter/<token>, or null. */
export async function newsletterAtom(token: string): Promise<string | null> {
  const { rows: senders } = await authPool.query<SenderRow>(
    `SELECT id, user_id, address, name, token, miniflux_feed_id, blocked_at
       FROM newsletter_sender WHERE token = $1 AND blocked_at IS NULL`,
    [token],
  );
  const sender = senders[0];
  if (!sender) return null;

  const { rows } = await authPool.query<{
    message_id: string;
    subject: string;
    html: string | null;
    text: string | null;
    link: string | null;
    received_at: Date;
  }>(
    `SELECT message_id, subject, html, text, link, received_at FROM newsletter_item
      WHERE sender_id = $1 ORDER BY received_at DESC LIMIT ${MAX_ITEMS_PER_SENDER}`,
    [sender.id],
  );
  const home = `https://${senderDomain(sender.address)}`;
  const items: AtomItem[] = rows.map((row) => ({
    guid: `newsletter:${row.message_id}`,
    link: row.link ?? home,
    title: row.subject || sender.name,
    summary: (row.text ?? '').slice(0, 300),
    content: row.html ?? htmlParagraphs(row.text ?? ''),
    image: null,
    publishedAt: row.received_at,
  }));
  return renderAtom({
    id: `newsletter:${sender.token.slice(0, 12)}`,
    title: sender.name || sender.address,
    pageUrl: home,
    selfUrl: newsletterFeedUrl(sender.token),
    items,
  });
}
