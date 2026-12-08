import 'server-only';
import { apiCopy } from '@/content/api';

import { getSession } from '@/lib/auth';
import { getMinifluxAccount } from '@/lib/minifluxAccount';
import { PublicApiError } from '@/lib/apiErrors';
import { decryptToken, encryptToken } from '@/lib/reader/crypto';
import { dbQuery } from '@/lib/reader/db';
import { AUTO_TAGS } from '@/lib/reader/detect';
import { mfFetchUser } from '@/lib/miniflux';
import type { ReaderPreferences } from '@/app/_lib/types';

export type ReaderContext = {
  userId: string;
  token: string;
};

type GlobalWithAccounts = typeof globalThis & {
  __readerKnownAccounts?: Map<string, string>;
};

const knownAccounts = ((
  globalThis as GlobalWithAccounts
).__readerKnownAccounts ??= new Map<string, string>());

/**
 * Makes sure the account row (with the encrypted Miniflux token) and the
 * built-in automatic tags exist. Cheap after the first call per process.
 */
export async function ensureAccount(
  userId: string,
  token: string,
): Promise<void> {
  if (knownAccounts.get(userId) === token) return;

  await dbQuery(
    `INSERT INTO reader.accounts (user_id, token_enc)
     VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET token_enc = EXCLUDED.token_enc`,
    [userId, encryptToken(token)],
  );

  for (const [index, tag] of AUTO_TAGS.entries()) {
    await dbQuery(
      `INSERT INTO reader.tags (user_id, title, slug, kind, position)
       VALUES ($1, $2, $3, 'auto', $4)
       ON CONFLICT (user_id, slug) DO NOTHING`,
      [userId, tag.title, tag.slug, 1000 + index],
    );
  }

  knownAccounts.set(userId, token);
}

/**
 * Signed-in user + their Miniflux token, for API routes.
 * Throws a PublicApiError (401) that apiErrorResponse turns into JSON.
 */
export async function getReaderContext(): Promise<ReaderContext> {
  const session = await getSession();
  if (!session) throw new PublicApiError(apiCopy.generic.unauthorized, 401);

  return getReaderContextForUser(session.user.id);
}

/**
 * Reader context for a user id that is already authenticated some other
 * way (an API token for the agent API).
 */
export async function getReaderContextForUser(
  userId: string,
): Promise<ReaderContext> {
  const token = (await getMinifluxAccount(userId))?.token;
  if (!token) {
    throw new PublicApiError(
      apiCopy.generic.notProvisioned,
      401,
    );
  }

  await ensureAccount(userId, token);
  return { userId, token };
}

/** Every account with a readable token, for the background sync. */
export async function listSyncAccounts(): Promise<ReaderContext[]> {
  const rows = await dbQuery<{ user_id: string; token_enc: string }>(
    'SELECT user_id, token_enc FROM reader.accounts',
  );
  const accounts: ReaderContext[] = [];
  for (const row of rows) {
    const token = decryptToken(row.token_enc);
    if (token) accounts.push({ userId: row.user_id, token });
  }
  return accounts;
}

export type ReaderBootState = {
  /** The account exists and its first sync is done: lists can load now. */
  ready: boolean;
  /** Miniflux's /v1/me for this user, when ready. */
  preferences: ReaderPreferences | null;
};

/**
 * Checked by the home page on the server, so a returning reader's lists
 * start loading right away instead of after a round trip to /api/bootstrap.
 * Any failure returns not-ready and the client provisions as before.
 */
export async function getReaderBootState(
  userId: string,
): Promise<ReaderBootState> {
  try {
    const token = (await getMinifluxAccount(userId))?.token;
    if (!token) return { ready: false, preferences: null };
    const [account] = await dbQuery<{ backfilled_at: Date | null }>(
      'SELECT backfilled_at FROM reader.accounts WHERE user_id = $1',
      [userId],
    );
    if (!account?.backfilled_at) return { ready: false, preferences: null };
    const preferences = await mfFetchUser<ReaderPreferences>(token, '/v1/me');
    return { ready: true, preferences };
  } catch {
    return { ready: false, preferences: null };
  }
}
