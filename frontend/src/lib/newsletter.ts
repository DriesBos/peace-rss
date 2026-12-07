import 'server-only';

import { authPool } from '@/lib/authDb';

/**
 * Newsletter sign-ups from the sign-up modal's checkbox. An address counts
 * (confirmed_at) only once that email has really signed in via its magic
 * link. Export the list with scripts/export-newsletter.sh.
 */
export const NEWSLETTER_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS newsletter_signups (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL DEFAULT 'signup',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at TIMESTAMPTZ,
  unsubscribed_at TIMESTAMPTZ
)`;

/** Adds the address, or re-subscribes it (keeps created_at). */
export async function addNewsletterSignup(email: string): Promise<void> {
  await authPool.query(
    `INSERT INTO newsletter_signups (email) VALUES ($1)
     ON CONFLICT (email) DO UPDATE SET unsubscribed_at = NULL`,
    [email],
  );
}

/** Marks the signed-in user's address confirmed. Never throws. */
export async function confirmNewsletterForUser(userId: string): Promise<void> {
  try {
    await authPool.query(
      `UPDATE newsletter_signups n SET confirmed_at = now()
       FROM "user" u
       WHERE u.id = $1 AND n.email = lower(trim(u.email)) AND n.confirmed_at IS NULL`,
      [userId],
    );
  } catch (err) {
    console.error('[newsletter] confirm failed', err);
  }
}
