import 'server-only';

import { PublicApiError } from '@/lib/apiErrors';
import type { ReaderContext } from '@/lib/reader/account';
import type { McpTool } from '@/lib/mcp/tools';

/**
 * A small, stateless MCP server over Streamable HTTP: every POST carries one
 * JSON-RPC message and gets one JSON answer. It speaks both the current
 * stateless protocol (2026-07-28: per-request `_meta`, `server/discover`)
 * and the older `initialize` handshake (2025-03-26 to 2025-11-25), which
 * most clients still use. No sessions, no SSE, no server-sent requests.
 */

export const MODERN_VERSIONS = ['2026-07-28'];
export const LEGACY_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
const SERVER_INFO = { name: 'komorebi-reader', title: 'Komorebi Reader', version: '1.0.0' };

export const MCP_INSTRUCTIONS =
  "Komorebi Reader is the user's RSS reader. These tools organise it: " +
  'list_feeds and list_tags first to see what they follow; discover_feed and add_feed to find and subscribe; ' +
  'update_feed, set_feed_tags, create_tag and rename_tag to organise; find_posts and set_post_saved to save posts; ' +
  'export_opml for a backup. Nothing can be deleted. Prefer one well-chosen feed per source over near-duplicates.';

const META_VERSION = 'io.modelcontextprotocol/protocolVersion';
const META_SERVER_INFO = 'io.modelcontextprotocol/serverInfo';

type JsonRpcId = string | number | null;
type JsonRpcRequest = {
  jsonrpc?: unknown;
  id?: JsonRpcId;
  method?: unknown;
  params?: Record<string, unknown>;
};

export type McpReply = { status: number; body: unknown | null };

const CAPABILITIES = { tools: { listChanged: false } };

function rpcError(id: JsonRpcId, code: number, message: string, data?: unknown) {
  return { jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } };
}

function rpcResult(id: JsonRpcId, result: Record<string, unknown>, modern: boolean) {
  return {
    jsonrpc: '2.0',
    id,
    result: modern
      ? { resultType: 'complete', ...result, _meta: { [META_SERVER_INFO]: SERVER_INFO } }
      : result,
  };
}

function toolDefinitions(tools: McpTool[]) {
  return tools.map(({ name, title, description, inputSchema, annotations }) => ({
    name,
    title,
    description,
    inputSchema,
    annotations: { title, ...annotations },
  }));
}

async function callTool(
  tools: McpTool[],
  params: Record<string, unknown>,
  getContext: () => Promise<ReaderContext>,
) {
  const tool = tools.find((item) => item.name === params.name);
  if (!tool) return null;
  const args =
    params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
      ? (params.arguments as Record<string, unknown>)
      : {};
  try {
    const value = await tool.run(await getContext(), args);
    return {
      content: [{ type: 'text', text: JSON.stringify(value, null, 2) }],
      structuredContent: value,
      isError: false,
    };
  } catch (err) {
    // Tool failures go back to the model as a result it can read and act on.
    if (!(err instanceof PublicApiError)) console.error(`[mcp] ${tool.name} failed`, err);
    const message =
      err instanceof PublicApiError && err.publicStatus < 500
        ? err.publicMessage
        : 'Something went wrong on the server. Try again in a moment.';
    return { content: [{ type: 'text', text: message }], isError: true };
  }
}

/** Handles one parsed JSON-RPC message. The caller has already authenticated. */
export async function handleMcpMessage(
  message: unknown,
  headers: Headers,
  tools: McpTool[],
  getContext: () => Promise<ReaderContext>,
): Promise<McpReply> {
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    return { status: 400, body: rpcError(null, -32600, 'Invalid Request: send one JSON-RPC object') };
  }
  const req = message as JsonRpcRequest;
  const id: JsonRpcId = req.id ?? null;
  const isNotification = req.id === undefined;
  if (req.jsonrpc !== '2.0' || typeof req.method !== 'string') {
    return { status: 400, body: rpcError(id, -32600, 'Invalid Request') };
  }
  const method = req.method;
  const params =
    req.params && typeof req.params === 'object' ? req.params : ({} as Record<string, unknown>);

  // Notifications (initialized, cancelled, …) need no answer.
  if (isNotification) return { status: 202, body: null };

  const meta = (params._meta ?? {}) as Record<string, unknown>;
  const metaVersion = typeof meta[META_VERSION] === 'string' ? (meta[META_VERSION] as string) : null;
  const headerVersion = headers.get('mcp-protocol-version');
  const requested = metaVersion ?? headerVersion;
  const modern = Boolean(metaVersion) || (headerVersion !== null && !LEGACY_VERSIONS.includes(headerVersion) && method !== 'initialize');

  if (modern) {
    if (headerVersion && metaVersion && headerVersion !== metaVersion) {
      return {
        status: 400,
        body: rpcError(id, -32020, 'Header mismatch: MCP-Protocol-Version does not match _meta'),
      };
    }
    const headerMethod = headers.get('mcp-method');
    if (headerMethod && headerMethod !== method) {
      return {
        status: 400,
        body: rpcError(id, -32020, `Header mismatch: Mcp-Method '${headerMethod}' does not match body '${method}'`),
      };
    }
    if (!requested || !MODERN_VERSIONS.includes(requested)) {
      return {
        status: 400,
        body: rpcError(id, -32022, 'Unsupported protocol version', {
          supported: [...MODERN_VERSIONS, ...LEGACY_VERSIONS],
          requested,
        }),
      };
    }
  }

  switch (method) {
    case 'initialize': {
      const asked = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
      return {
        status: 200,
        body: rpcResult(
          id,
          {
            protocolVersion: LEGACY_VERSIONS.includes(asked) ? asked : LEGACY_VERSIONS[0],
            capabilities: CAPABILITIES,
            serverInfo: SERVER_INFO,
            instructions: MCP_INSTRUCTIONS,
          },
          false,
        ),
      };
    }
    case 'server/discover':
      return {
        status: 200,
        body: rpcResult(
          id,
          {
            supportedVersions: [...MODERN_VERSIONS, ...LEGACY_VERSIONS],
            capabilities: CAPABILITIES,
            instructions: MCP_INSTRUCTIONS,
            ttlMs: 3_600_000,
            cacheScope: 'public',
          },
          true,
        ),
      };
    case 'ping':
      return { status: 200, body: rpcResult(id, {}, modern) };
    case 'tools/list':
      return {
        status: 200,
        body: rpcResult(
          id,
          { tools: toolDefinitions(tools), ...(modern ? { ttlMs: 3_600_000, cacheScope: 'public' } : {}) },
          modern,
        ),
      };
    case 'tools/call': {
      const result = await callTool(tools, params, getContext);
      if (!result) {
        return { status: modern ? 400 : 200, body: rpcError(id, -32602, `Unknown tool: ${String(params.name)}`) };
      }
      return { status: 200, body: rpcResult(id, result, modern) };
    }
    case 'resources/list':
      return { status: 200, body: rpcResult(id, { resources: [] }, modern) };
    case 'prompts/list':
      return { status: 200, body: rpcResult(id, { prompts: [] }, modern) };
    default:
      return {
        status: modern ? 404 : 200,
        body: rpcError(id, -32601, `Method not found: ${method}`),
      };
  }
}
