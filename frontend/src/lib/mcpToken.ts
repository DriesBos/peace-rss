import 'server-only';

import { createHash, randomBytes } from 'node:crypto';
import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto';
import { authPool } from '@/lib/authDb';

/**
 * One MCP token per user, so their AI agents can reach /api/mcp.
 * Lookups use a SHA-256 hash; the token is also stored encrypted (with
 * MINIFLUX_TOKEN_KEY, like the Miniflux token) so Settings > MCP can show
 * it again. "New token" replaces it, which cuts off the old one.
 */

export const MCP_TOKEN_PREFIX = 'kmr_';

export const MCP_TOKEN_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS mcp_token (
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  token_encrypted TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ
)`;

function tokenKey(): string {
  const key = process.env.MINIFLUX_TOKEN_KEY;
  if (!key) throw new Error('MINIFLUX_TOKEN_KEY is not set');
  return key;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Makes a new token for the user, replacing any old one. */
export async function rotateMcpToken(userId: string): Promise<string> {
  const token = `${MCP_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
  await authPool.query(
    `INSERT INTO mcp_token (user_id, token_hash, token_encrypted)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE
       SET token_hash = EXCLUDED.token_hash,
           token_encrypted = EXCLUDED.token_encrypted,
           created_at = now(),
           last_used_at = NULL`,
    [userId, hashToken(token), await symmetricEncrypt({ key: tokenKey(), data: token })],
  );
  return token;
}

/** The user's token, created on first use. */
export async function getOrCreateMcpToken(userId: string): Promise<string> {
  const { rows } = await authPool.query<{ token_encrypted: string }>(
    'SELECT token_encrypted FROM mcp_token WHERE user_id = $1',
    [userId],
  );
  if (!rows[0]) return rotateMcpToken(userId);
  return symmetricDecrypt({ key: tokenKey(), data: rows[0].token_encrypted });
}

/** The user id a token belongs to, or null. Also records when it was used. */
export async function verifyMcpToken(token: string): Promise<string | null> {
  if (!token.startsWith(MCP_TOKEN_PREFIX) || token.length > 200) return null;
  const { rows } = await authPool.query<{ user_id: string }>(
    'UPDATE mcp_token SET last_used_at = now() WHERE token_hash = $1 RETURNING user_id',
    [hashToken(token)],
  );
  return rows[0]?.user_id ?? null;
}

/** Reads "Authorization: Bearer kmr_…" from a request. */
export function bearerToken(request: Request): string | null {
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
  return match ? match[1] : null;
}
