import 'server-only';
import { apiCopy } from '@/content/api';

import { NextResponse } from 'next/server';
import { apiErrorResponse, PublicApiError } from '@/lib/apiErrors';
import { getSession } from '@/lib/auth';
import { getOrCreateMcpToken, rotateMcpToken } from '@/lib/mcpToken';

export const runtime = 'nodejs';

/** Browser session only: an MCP token can't read or replace itself. */
async function requireUserId(): Promise<string> {
  const session = await getSession();
  if (!session) throw new PublicApiError(apiCopy.generic.unauthorized, 401);
  return session.user.id;
}

/** GET /api/mcp-token: the user's MCP token (created on first call). */
export async function GET() {
  try {
    return NextResponse.json(
      { token: await getOrCreateMcpToken(await requireUserId()) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return apiErrorResponse(err, 'Failed to read MCP token');
  }
}

/** POST /api/mcp-token: replaces the token; the old one stops working. */
export async function POST() {
  try {
    return NextResponse.json(
      { token: await rotateMcpToken(await requireUserId()) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return apiErrorResponse(err, 'Failed to create MCP token');
  }
}
