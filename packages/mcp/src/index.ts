#!/usr/bin/env node

/**
 * @verifiedstate/mcp — stdio MCP server that proxies to mcp.verifiedstate.ai/mcp
 *
 * Usage: VERIFIEDSTATE_API_KEY=vs_live_... npx @verifiedstate/mcp
 */

const MCP_URL = 'https://mcp.verifiedstate.ai/mcp';

/**
 * Returns the MCP JSON config block for easy setup in Claude Code,
 * Cursor, Windsurf, or any MCP client.
 *
 * @example
 * // Add to your MCP config:
 * import { getConfig } from '@verifiedstate/mcp';
 * console.log(JSON.stringify(getConfig('vs_live_...', 'my-namespace'), null, 2));
 */
export function getConfig(apiKey: string, namespaceId?: string): Record<string, unknown> {
  return {
    mcpServers: {
      verifiedstate: {
        command: 'npx',
        args: ['-y', '@verifiedstate/mcp'],
        env: {
          VERIFIEDSTATE_API_KEY: apiKey,
          ...(namespaceId ? { VERIFIEDSTATE_NAMESPACE_ID: namespaceId } : {}),
        },
      },
    },
  };
}

const API_KEY = process.env.VERIFIEDSTATE_API_KEY ?? '';
const NAMESPACE_ID = process.env.VERIFIEDSTATE_NAMESPACE_ID ?? '';

if (!API_KEY) {
  process.stderr.write('Warning: VERIFIEDSTATE_API_KEY not set. tools/call will require it.\n');
  process.stderr.write('Get one at https://verifiedstate.ai/keys\n');
}

// ── Static tool definitions (returned without auth) ──────────────

const TOOLS = [
  { name: 'memory_ingest', description: 'Ingest raw content into verified memory. Creates an artifact and evidence spans.', inputSchema: { type: 'object', properties: { namespace_id: { type: 'string' }, content: { type: 'string' }, source_type: { type: 'string' }, source_id: { type: 'string' } }, required: ['namespace_id', 'content', 'source_type'] } },
  { name: 'memory_query', description: 'Semantic search over verified memory. Returns ranked assertions with receipts.', inputSchema: { type: 'object', properties: { namespace_id: { type: 'string' }, query_text: { type: 'string' }, limit: { type: 'integer' } }, required: ['namespace_id', 'query_text'] } },
  { name: 'memory_verify', description: 'Run verification ladder on an assertion. Produces a signed receipt.', inputSchema: { type: 'object', properties: { assertion_id: { type: 'string' }, namespace_id: { type: 'string' } }, required: ['assertion_id', 'namespace_id'] } },
  { name: 'memory_health', description: 'Get memory health stats for a namespace.', inputSchema: { type: 'object', properties: { namespace_id: { type: 'string' } }, required: ['namespace_id'] } },
  { name: 'meter_authorize', description: 'Create a spend authorization capability for an agent.', inputSchema: { type: 'object', properties: { namespace_id: { type: 'string' }, authorized_agent_id: { type: 'string' }, max_budget_cents: { type: 'integer' } }, required: ['namespace_id', 'authorized_agent_id', 'max_budget_cents'] } },
  { name: 'meter_spend', description: 'Submit a spend receipt for a billable event.', inputSchema: { type: 'object', properties: { namespace_id: { type: 'string' }, actor_id: { type: 'string' }, provider_id: { type: 'string' }, usage_unit: { type: 'string' }, usage_quantity: { type: 'number' }, cost_cents: { type: 'integer' }, occurred_at: { type: 'string' } }, required: ['namespace_id', 'actor_id', 'provider_id', 'usage_unit', 'usage_quantity', 'cost_cents', 'occurred_at'] } },
  { name: 'meter_budget', description: 'Check remaining budget for a capability.', inputSchema: { type: 'object', properties: { capability_id: { type: 'string' } }, required: ['capability_id'] } },
  { name: 'meter_settle', description: 'Finalize verified receipts into a settlement with a Merkle root.', inputSchema: { type: 'object', properties: { namespace_id: { type: 'string' }, capability_id: { type: 'string' }, task_id: { type: 'string' } }, required: ['namespace_id'] } },
  { name: 'meter_verify', description: 'Verify integrity of a spend receipt.', inputSchema: { type: 'object', properties: { receipt_id: { type: 'string' } }, required: ['receipt_id'] } },
  { name: 'meter_receipts', description: 'List and filter spend receipts.', inputSchema: { type: 'object', properties: { namespace_id: { type: 'string' }, capability_id: { type: 'string' }, status: { type: 'string' }, limit: { type: 'integer' } }, required: ['namespace_id'] } },
  { name: 'session_save', description: 'Save current session state for cross-session continuity.', inputSchema: { type: 'object', properties: { project: { type: 'string' }, summary: { type: 'string' }, files_changed: { type: 'array', items: { type: 'string' } }, decisions: { type: 'array', items: { type: 'string' } }, next_steps: { type: 'array', items: { type: 'string' } }, blockers: { type: 'array', items: { type: 'string' } } }, required: ['project', 'summary'] } },
  { name: 'session_load', description: 'Load last saved session state for a project.', inputSchema: { type: 'object', properties: { project: { type: 'string' } }, required: ['project'] } },
];

// ── JSON-RPC helpers ──────────────────────────────────────────────

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id: string | number | null;
  method: string;
  params?: unknown;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

function respond(id: string | number | null, result: unknown): void {
  const msg: JsonRpcResponse = { jsonrpc: '2.0', id, result };
  const json = JSON.stringify(msg);
  process.stdout.write(`Content-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`);
}

function respondError(id: string | number | null, code: number, message: string): void {
  const msg: JsonRpcResponse = { jsonrpc: '2.0', id, error: { code, message } };
  const json = JSON.stringify(msg);
  process.stdout.write(`Content-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`);
}

// ── Proxy to remote MCP server ────────────────────────────────────

async function proxyToRemote(rpc: JsonRpcRequest): Promise<JsonRpcResponse> {
  const res = await fetch(MCP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`,
    },
    body: JSON.stringify(rpc),
  });

  if (!res.ok) {
    return {
      jsonrpc: '2.0',
      id: rpc.id,
      error: { code: -32603, message: `Remote MCP server returned ${res.status}` },
    };
  }

  return (await res.json()) as JsonRpcResponse;
}

// ── Handle a single JSON-RPC message ──────────────────────────────

async function handleMessage(rpc: JsonRpcRequest): Promise<void> {
  const { method, id } = rpc;

  // Handle initialize locally (stdio server info)
  if (method === 'initialize') {
    respond(id, {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'verifiedstate-mcp', version: '1.0.0' },
    });
    return;
  }

  // Notifications don't need a response
  if (method === 'notifications/initialized') {
    return;
  }

  if (method === 'ping') {
    respond(id, {});
    return;
  }

  // tools/list — respond locally, no auth needed
  if (method === 'tools/list') {
    respond(id, { tools: TOOLS });
    return;
  }

  // Everything below requires a valid API key
  if (!API_KEY) {
    respondError(id, -32600, 'VERIFIEDSTATE_API_KEY environment variable is required. Get one at https://verifiedstate.ai/keys');
    return;
  }

  // Inject namespace_id into tool call arguments if not present
  if (method === 'tools/call') {
    const params = rpc.params as { name?: string; arguments?: Record<string, unknown> } | undefined;
    if (params?.arguments && NAMESPACE_ID && !params.arguments.namespace_id) {
      params.arguments.namespace_id = NAMESPACE_ID;
    }
  }

  // Forward everything else to the remote server
  const response = await proxyToRemote(rpc);

  if (response.error) {
    respondError(id, response.error.code, response.error.message);
  } else {
    respond(id, response.result);
  }
}

// ── stdio transport (Content-Length framed JSON-RPC) ──────────────

let buffer = '';

function processBuffer(): void {
  while (true) {
    // Look for Content-Length header
    const headerEnd = buffer.indexOf('\r\n\r\n');
    if (headerEnd === -1) break;

    const header = buffer.slice(0, headerEnd);
    const match = header.match(/Content-Length:\s*(\d+)/i);
    if (!match) {
      // No Content-Length header — try parsing as bare JSON (some clients skip headers)
      const nlIndex = buffer.indexOf('\n');
      if (nlIndex === -1) break;
      const line = buffer.slice(0, nlIndex).trim();
      buffer = buffer.slice(nlIndex + 1);
      if (line) {
        try {
          const rpc = JSON.parse(line) as JsonRpcRequest;
          handleMessage(rpc).catch(e => {
            process.stderr.write(`Error: ${(e as Error).message}\n`);
          });
        } catch {
          // skip invalid lines
        }
      }
      continue;
    }

    const contentLength = parseInt(match[1]!, 10);
    const bodyStart = headerEnd + 4;
    if (buffer.length < bodyStart + contentLength) break; // not enough data yet

    const body = buffer.slice(bodyStart, bodyStart + contentLength);
    buffer = buffer.slice(bodyStart + contentLength);

    try {
      const rpc = JSON.parse(body) as JsonRpcRequest;
      handleMessage(rpc).catch(e => {
        process.stderr.write(`Error: ${(e as Error).message}\n`);
      });
    } catch {
      process.stderr.write('Failed to parse JSON-RPC message\n');
    }
  }
}

process.stdin.setEncoding('utf-8');
process.stdin.on('data', (chunk: string) => {
  buffer += chunk;
  processBuffer();
});

process.stdin.on('end', () => {
  process.exit(0);
});

process.stderr.write('VerifiedState MCP server started (stdio transport)\n');
process.stderr.write(`Proxying to ${MCP_URL}\n`);
