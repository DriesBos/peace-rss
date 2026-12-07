import 'server-only';

import { betterAuth } from 'better-auth';
import { nextCookies } from 'better-auth/next-js';
import { magicLink } from 'better-auth/plugins';
import { headers } from 'next/headers';
import { authPool } from '@/lib/authDb';
import { sendMagicLinkEmail } from '@/lib/authEmail';
import { confirmNewsletterForUser } from '@/lib/newsletter';

const DAY = 60 * 60 * 24;

export const auth = betterAuth({
  appName: 'Komorebi Reader',
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: authPool,
  session: {
    // 90-day sliding session: each day of use pushes expiry 90 days out.
    expiresIn: 90 * DAY,
    updateAge: DAY,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  // Sign-up is open (Dries, Dec 2026), so limit how often links can be
  // requested. Counters live in Postgres (`rateLimit` table, created by the
  // startup migration) so they survive restarts and deploys. Caddy sets
  // X-Forwarded-For to the client address, which Better Auth reads.
  rateLimit: {
    enabled: process.env.NODE_ENV === 'production',
    storage: 'database',
    window: 60,
    max: 100,
    customRules: {
      // Each request sends an email: 5 per IP per 10 minutes.
      '/sign-in/magic-link': { window: 10 * 60, max: 5 },
      '/magic-link/verify': { window: 60, max: 10 },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // A real sign-in confirms a newsletter sign-up for that address.
        // Never throws, so it can't break sign-in.
        after: async (session) => {
          await confirmNewsletterForUser(session.userId);
        },
      },
    },
  },
  plugins: [
    // Sign-in is an email link only: the same flow signs up new users and
    // signs in existing ones, so there are no passwords to manage.
    magicLink({
      expiresIn: 15 * 60,
      sendMagicLink: async ({ email, url, token }) => {
        // Point the link at our own page, which verifies the token from the
        // browser. Mail scanners that pre-open links (Outlook Safe Links) then
        // can't use up the one-time token before the user clicks.
        const link = new URL('/', url);
        link.searchParams.set('mode', 'magic');
        link.searchParams.set('token', token);
        await sendMagicLinkEmail(email, link.toString());
      },
    }),
    // Must stay last so plugin endpoints can set cookies in Next.js.
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;

/** The current session in a Server Component or route handler, or null. */
export async function getSession(): Promise<Session | null> {
  return auth.api.getSession({ headers: await headers() });
}
