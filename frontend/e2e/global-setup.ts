import { createHmac, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

/**
 * Signs in for the visual tests without a magic link: creates a Better Auth
 * session row in the local auth database and writes the signed session cookie
 * to e2e/.local/auth.json. Uses E2E_USER_ID, or else the local account whose
 * Miniflux user has the most feeds. Local development only.
 */
function readEnv(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m?.[1] && m[2] !== undefined) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

const SESSION_AGENT = 'playwright-visual';

export default async function globalSetup() {
  const env = readEnv(path.resolve(__dirname, '../../.env.local'));
  const base = `postgres://${env.POSTGRES_USER}:${env.POSTGRES_PASSWORD}@localhost:5433`;
  const auth = new Client({ connectionString: `${base}/komorebi_auth?sslmode=disable` });
  await auth.connect();
  try {
    let userId = process.env.E2E_USER_ID;
    if (!userId) {
      const mf = new Client({ connectionString: `${base}/${env.POSTGRES_DB}?sslmode=disable` });
      await mf.connect();
      const counts = await mf.query(
        'select user_id, count(*)::int as n from feeds group by user_id order by n desc',
      );
      await mf.end();
      const links = await auth.query('select user_id, miniflux_user_id from miniflux_account');
      const byMiniflux = new Map(links.rows.map((r) => [r.miniflux_user_id, r.user_id]));
      userId = counts.rows.map((r) => byMiniflux.get(r.user_id)).find(Boolean);
    }
    if (!userId) throw new Error('No local account with feeds; set E2E_USER_ID.');

    await auth.query('delete from session where "userId" = $1 and "userAgent" = $2', [userId, SESSION_AGENT]);
    const token = randomBytes(24).toString('base64url');
    await auth.query(
      `insert into session (id, token, "userId", "expiresAt", "updatedAt", "userAgent")
       values ($1, $2, $3, now() + interval '1 day', now(), $4)`,
      [randomBytes(16).toString('hex'), token, userId, SESSION_AGENT],
    );
    const signature = createHmac('sha256', env.BETTER_AUTH_SECRET ?? '').update(token).digest('base64');
    const dir = path.resolve(__dirname, '.local');
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      path.join(dir, 'auth.json'),
      JSON.stringify({
        cookies: [
          {
            name: 'better-auth.session_token',
            value: encodeURIComponent(`${token}.${signature}`),
            domain: 'localhost',
            path: '/',
            expires: Math.floor(Date.now() / 1000) + 86400,
            httpOnly: true,
            secure: false,
            sameSite: 'Lax',
          },
        ],
        origins: [],
      }),
    );
  } finally {
    await auth.end();
  }
}
