import 'server-only';

import { randomInt } from 'node:crypto';
import { authPool } from '@/lib/authDb';
import { ADDRESS_WORDS } from './words';

/**
 * One private address per user for newsletters, three readable words:
 * palm-orange-bike@in.komorebi-reader.com. "New address" replaces it, so
 * mail to the old one is dropped from then on.
 */

export function newsletterEmailDomain(): string {
  return (process.env.NEWSLETTER_EMAIL_DOMAIN || 'in.komorebi-reader.com').trim().toLowerCase();
}

function randomLocalPart(): string {
  return Array.from({ length: 3 }, () => ADDRESS_WORDS[randomInt(ADDRESS_WORDS.length)]).join('-');
}

function fullAddress(localPart: string): string {
  return `${localPart}@${newsletterEmailDomain()}`;
}

/** Writes a fresh unused address for the user (insert or replace). */
async function assignAddress(userId: string): Promise<string> {
  // ~1.3 billion combinations, so a clash is rare; try a few times anyway.
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const localPart = randomLocalPart();
    const { rowCount } = await authPool.query(
      `INSERT INTO newsletter_address (user_id, local_part) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET local_part = EXCLUDED.local_part, created_at = now()`,
      [userId, localPart],
    ).catch((err: { code?: string }) => {
      // 23505: another user just took this local part.
      if (err.code === '23505') return { rowCount: 0 };
      throw err;
    });
    if (rowCount) return fullAddress(localPart);
  }
  throw new Error('Could not find a free newsletter address');
}

/** The user's address, created on first use. */
export async function getOrCreateNewsletterAddress(userId: string): Promise<string> {
  const { rows } = await authPool.query<{ local_part: string }>(
    'SELECT local_part FROM newsletter_address WHERE user_id = $1',
    [userId],
  );
  if (rows[0]) return fullAddress(rows[0].local_part);
  return assignAddress(userId);
}

/** Replaces the user's address; the old one stops working. */
export function rotateNewsletterAddress(userId: string): Promise<string> {
  return assignAddress(userId);
}

/**
 * The user an incoming recipient belongs to, or null. Only addresses on our
 * receiving domain count; plus-tags (word-word-word+anything@) are ignored.
 */
export async function userIdForRecipient(recipient: string): Promise<string | null> {
  const address = recipient.trim().toLowerCase();
  const at = address.lastIndexOf('@');
  if (at < 1 || address.slice(at + 1) !== newsletterEmailDomain()) return null;
  const localPart = address.slice(0, at).split('+')[0]!;
  if (!/^[a-z]+(-[a-z]+){2}$/.test(localPart)) return null;
  const { rows } = await authPool.query<{ user_id: string }>(
    'SELECT user_id FROM newsletter_address WHERE local_part = $1',
    [localPart],
  );
  return rows[0]?.user_id ?? null;
}
