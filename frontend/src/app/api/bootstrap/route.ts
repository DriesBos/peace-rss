import 'server-only';

import { NextResponse } from 'next/server';
import { auth, clerkClient } from '@clerk/nextjs/server';
import { randomBytes, randomInt } from 'node:crypto';
import { apiErrorResponse } from '@/lib/apiErrors';
import {
  MinifluxApiError,
  mfFetchAdmin,
  mfFetchUser,
  mfFetchUserBasicAuth,
} from '@/lib/miniflux';
import { ensureAccount } from '@/lib/reader/account';
import { ensureInitialSync } from '@/lib/reader/sync';

export const runtime = 'nodejs';

type MinifluxUser = {
  id: number;
  username: string;
};

type MinifluxApiKey = {
  id: number;
  user_id: number;
  token: string;
  description: string;
  created_at: string;
};

/**
 * Generate a stable, sanitized username from Clerk user data
 * Format: emailPrefix-userIdSuffix (e.g., driesbos-7h3k)
 */
function generateUsername(email: string | undefined, userId: string): string {
  let prefix = 'user';
  if (email) {
    const emailPrefix = email.split('@')[0];
    // Sanitize: only alphanumeric and dash
    prefix = emailPrefix.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
    // Remove leading/trailing dashes
    prefix = prefix.replace(/^-+|-+$/g, '');
    // Collapse multiple dashes
    prefix = prefix.replace(/-+/g, '-');
    // Limit length
    if (prefix.length > 20) prefix = prefix.slice(0, 20);
    if (prefix.length === 0) prefix = 'user';
  }

  // Add suffix from userId (last 4 chars)
  const suffix = userId.slice(-4);
  return `${prefix}-${suffix}`;
}

/**
 * Generate a random password for the Miniflux user
 * Only used once during provisioning to create the user and generate API key
 */
function generateRandomPassword(): string {
  // 24 random alphanumeric characters
  const chars =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let password = '';
  for (let i = 0; i < 24; i++) {
    password += chars.charAt(randomInt(chars.length));
  }
  return password;
}

/**
 * True if Miniflux still accepts the token. A token goes stale when the
 * Miniflux database is reset (common locally) while Clerk keeps the old one.
 */
async function tokenIsValid(token: string): Promise<boolean> {
  try {
    await mfFetchUser(token, '/v1/me');
    return true;
  } catch (err) {
    if (err instanceof MinifluxApiError && err.publicStatus === 401) return false;
    throw err;
  }
}

/** Looks up a Miniflux user by username; null when it does not exist. */
async function findMinifluxUser(
  username: string
): Promise<MinifluxUser | null> {
  try {
    return await mfFetchAdmin<MinifluxUser>(
      `/v1/users/${encodeURIComponent(username)}`
    );
  } catch (err) {
    if (err instanceof MinifluxApiError && err.publicStatus === 404) return null;
    throw err;
  }
}

/**
 * Registers the user in our own database and, on the first visit,
 * waits for their feeds and entries to be copied over from Miniflux.
 */
async function prepareReader(userId: string, token: string): Promise<void> {
  await ensureAccount(userId, token);
  await ensureInitialSync({ userId, token });
}

/**
 * POST /api/bootstrap
 *
 * Provisions a Miniflux user for the currently authenticated Clerk user.
 * If already provisioned, returns success immediately.
 *
 * Steps:
 * 1. Check if user already has minifluxToken in Clerk privateMetadata
 * 2. If not, create Miniflux user (admin endpoint)
 * 3. Create API key for that user (authenticated as the new user)
 * 4. Store token in Clerk privateMetadata
 */
export async function POST() {
  try {
    // 1. Require Clerk authentication
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 2. Get Clerk user data
    const client = await clerkClient();
    const user = await client.users.getUser(userId);

    // 3. Check if already provisioned
    const metadata = user.privateMetadata as
      | { minifluxToken?: string; minifluxUsername?: string }
      | undefined;
    if (metadata?.minifluxToken) {
      if (await tokenIsValid(metadata.minifluxToken)) {
        await prepareReader(userId, metadata.minifluxToken);
        return NextResponse.json({
          ok: true,
          provisioned: true,
          minifluxUsername: metadata.minifluxUsername ?? null,
        });
      }
      console.warn(
        `Miniflux rejected the stored token for ${userId}; issuing a new one.`
      );
    }

    // 4. Provision new Miniflux user
    const email = user.emailAddresses[0]?.emailAddress;
    let username = generateUsername(email, userId);
    const password = generateRandomPassword();

    // 5. Reuse the Miniflux user from metadata if it still exists (reset its
    // password so we can mint a new API key), otherwise create one.
    let minifluxUser: MinifluxUser | null = null;
    let createdUser = false;
    if (metadata?.minifluxUsername) {
      minifluxUser = await findMinifluxUser(metadata.minifluxUsername);
      if (minifluxUser) {
        await mfFetchAdmin(`/v1/users/${minifluxUser.id}`, {
          method: 'PUT',
          body: JSON.stringify({ password }),
        });
        username = minifluxUser.username;
      }
    }

    if (!minifluxUser) {
      try {
        minifluxUser = await mfFetchAdmin<MinifluxUser>('/v1/users', {
          method: 'POST',
          body: JSON.stringify({
            username,
            password,
            is_admin: false,
          }),
        });
      } catch (err) {
        // If username already exists, try with random suffix
        if (err instanceof MinifluxApiError && err.body.includes('already exists')) {
          const randomSuffix = randomBytes(2).toString('hex');
          username = `${username}-${randomSuffix}`;

          try {
            minifluxUser = await mfFetchAdmin<MinifluxUser>('/v1/users', {
              method: 'POST',
              body: JSON.stringify({
                username,
                password,
                is_admin: false,
              }),
            });
          } catch (retryErr) {
            console.error(
              'Failed to create Miniflux user after retry:',
              retryErr
            );
            return NextResponse.json(
              { error: 'Failed to create Miniflux user' },
              { status: 500 }
            );
          }
        } else {
          console.error('Failed to create Miniflux user:', err);
          return NextResponse.json(
            { error: 'Failed to create Miniflux user' },
            { status: 500 }
          );
        }
      }
      createdUser = true;
    }

    // 6. Create API key for the new user (authenticate as the new user)
    let apiKey: MinifluxApiKey;
    try {
      apiKey = await mfFetchUserBasicAuth<MinifluxApiKey>(
        username,
        password,
        '/v1/api-keys',
        {
          method: 'POST',
          body: JSON.stringify({
            description: `Auto-generated for Clerk user ${userId} (${new Date().toISOString()})`,
          }),
        }
      );
    } catch (err) {
      console.error('Failed to create API key:', err);
      if (minifluxUser && createdUser) {
        try {
          await mfFetchAdmin(`/v1/users/${minifluxUser.id}`, {
            method: 'DELETE',
          });
        } catch (cleanupErr) {
          console.error('Failed to clean up Miniflux user:', cleanupErr);
        }
      }
      return NextResponse.json(
        { error: 'Failed to create API key' },
        { status: 500 }
      );
    }

    // 7. Store token in Clerk privateMetadata (merge, don't overwrite)
    try {
      const existing = (user.privateMetadata ?? {}) as Record<string, unknown>;

      await client.users.updateUser(userId, {
        privateMetadata: {
          ...existing,
          minifluxToken: apiKey.token,
          minifluxUsername: username,
        },
      });
    } catch (err) {
      console.error('Failed to update Clerk metadata:', err);
      return NextResponse.json(
        { error: 'Failed to save user token' },
        { status: 500 }
      );
    }

    await prepareReader(userId, apiKey.token);

    return NextResponse.json({
      ok: true,
      provisioned: true,
    });
  } catch (err) {
    return apiErrorResponse(err, 'Bootstrap error');
  }
}
