import 'server-only';

import { NextResponse } from 'next/server';
import { bearerToken, verifyMcpToken } from '@/lib/mcpToken';
import { handleMcpMessage } from '@/lib/mcp/protocol';
import { MCP_TOOLS } from '@/lib/mcp/tools';
import { getReaderContextForUser } from '@/lib/reader/account';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Agent API: a remote MCP server (Streamable HTTP, stateless JSON).
 * Auth: `Authorization: Bearer kmr_…`, the user's token from
 * Menu > Settings > MCP. See docs/MCP.md.
 */

function unauthorized(message: string) {
  return NextResponse.json(
    { jsonrpc: '2.0', id: null, error: { code: -32001, message } },
    {
      status: 401,
      headers: {
        'WWW-Authenticate': 'Bearer realm="komorebi-reader", error="invalid_token"',
      },
    },
  );
}

/** Spec: refuse browser requests from other sites (DNS rebinding, CSRF). */
function originAllowed(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  const allowed = new Set<string>([new URL(request.url).origin]);
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (host) {
    allowed.add(`https://${host}`);
    allowed.add(`http://${host}`);
  }
  if (process.env.BETTER_AUTH_URL) {
    try {
      allowed.add(new URL(process.env.BETTER_AUTH_URL).origin);
    } catch {
      // ignore a malformed env value
    }
  }
  return allowed.has(origin);
}

export async function POST(request: Request) {
  if (!originAllowed(request)) {
    return NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Origin not allowed' } },
      { status: 403 },
    );
  }

  const token = bearerToken(request);
  if (!token) {
    return unauthorized(
      'Missing token. Copy yours in Komorebi Reader: Menu > Settings > MCP.',
    );
  }
  const userId = await verifyMcpToken(token);
  if (!userId) return unauthorized('Invalid token. It may have been replaced: copy the current one from Menu > Settings > MCP.');

  let message: unknown;
  try {
    message = await request.json();
  } catch {
    return NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } },
      { status: 400 },
    );
  }

  const reply = await handleMcpMessage(message, request.headers, MCP_TOOLS, () =>
    getReaderContextForUser(userId),
  );
  if (reply.body === null) return new NextResponse(null, { status: reply.status });
  return NextResponse.json(reply.body, {
    status: reply.status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

/** No server-to-client stream and no sessions (spec: answer 405). */
function methodNotAllowed() {
  return new NextResponse(null, { status: 405, headers: { Allow: 'POST' } });
}

export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;
