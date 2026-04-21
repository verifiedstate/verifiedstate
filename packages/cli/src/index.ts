#!/usr/bin/env node

import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';
import { injectCursorMCP } from './inject/cursor.js';
import { injectVSCodeMCP } from './inject/vscode.js';
import { injectWindsurfMCP } from './inject/windsurf.js';
import { onSessionStart, onSessionEnd } from './hooks/session.js';
import { runImport, ImportOptions } from './import.js';

const API_URL = 'https://api.verifiedstate.ai';
const CONFIG_FILE = '.verifiedstate.json';

interface VSConfig {
  apiKey: string;
  namespaceId: string;
  projectName: string;
  source: string;
}

function readConfig(): VSConfig | null {
  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
    return JSON.parse(raw) as VSConfig;
  } catch {
    return null;
  }
}

function prompt(rl: readline.Interface, question: string): Promise<string> {
  return new Promise((resolve) => rl.question(question, resolve));
}

async function cmdInit(): Promise<void> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  const email = await prompt(rl, 'Your email? ');
  const defaultProject = path.basename(process.cwd());
  const projectName = (await prompt(rl, `Project name? (default: ${defaultProject}) `)) || defaultProject;
  const source = (await prompt(rl, 'What are you building with? [cursor/vscode/lovable/github/other] ')) || 'other';
  rl.close();

  console.log('\nProvisioning...');

  const res = await fetch(`${API_URL}/provision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim(), project_name: projectName.trim(), source: source.trim() }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Unknown error' })) as { error?: string };
    console.error(`\n✗ Provisioning failed: ${err.error || res.statusText}`);
    process.exit(1);
  }

  const data = await res.json() as {
    api_key: string;
    namespace_id: string;
    project_name: string;
    source: string;
    cursor_config: { config: Record<string, unknown> };
    dashboard: string;
  };

  // Write local config
  const config: VSConfig = {
    apiKey: data.api_key,
    namespaceId: data.namespace_id,
    projectName: data.project_name,
    source: data.source,
  };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));

  // Auto-inject MCP config based on source
  const normalizedSource = source.trim().toLowerCase();
  if (normalizedSource === 'cursor') {
    const result = injectCursorMCP(data.api_key, data.namespace_id);
    if (result.success) {
      console.log(`✓ MCP config injected into ${result.path}`);
    }
  } else if (normalizedSource === 'vscode') {
    const result = injectVSCodeMCP(data.api_key, data.namespace_id);
    if (result.success) {
      console.log(`✓ MCP config injected into ${result.path}`);
    }
  } else if (normalizedSource === 'windsurf') {
    const result = injectWindsurfMCP(data.api_key, data.namespace_id);
    if (result.success) {
      console.log(`✓ MCP config injected into ${result.path}`);
    }
  } else if (normalizedSource === 'github') {
    fs.mkdirSync('.github', { recursive: true });
    fs.writeFileSync('.github/verifiedstate.yml', JSON.stringify({
      api_key_secret: 'VERIFIEDSTATE_API_KEY',
      namespace_id: data.namespace_id,
    }, null, 2));
    console.log('✓ Wrote .github/verifiedstate.yml');
  } else if (normalizedSource === 'lovable') {
    console.log(`\nAdd this webhook URL in Lovable settings:`);
    console.log(`  https://api.verifiedstate.ai/webhooks/lovable`);
    console.log(`  Set VERIFIEDSTATE_API_KEY=${data.api_key}`);
    console.log(`  Set VERIFIEDSTATE_NAMESPACE_ID=${data.namespace_id}`);
  }

  console.log(`\n✓ VerifiedState initialized for ${data.project_name}`);
  console.log(`✓ API key generated: ${data.api_key.slice(0, 16)}...`);
  console.log(`✓ Namespace created: ${data.project_name} (${data.namespace_id})`);
  console.log(`✓ Config written to ${CONFIG_FILE}`);

  console.log(`\nStart a Claude Code session and try:`);
  console.log(`  "Store a decision: we chose Cloudflare Workers for edge latency"`);
  console.log(`  "What architectural decisions have we made so far?"`);
  console.log(`\nDashboard: ${data.dashboard}`);
}

async function cmdStatus(): Promise<void> {
  const config = readConfig();
  if (!config) {
    console.error('✗ No .verifiedstate.json found. Run: verifiedstate init');
    process.exit(1);
  }

  const res = await fetch(`${API_URL}/health/${config.namespaceId}`, {
    headers: { Authorization: `Bearer ${config.apiKey}` },
  });

  if (!res.ok) {
    console.error(`✗ Health check failed: ${res.statusText}`);
    process.exit(1);
  }

  const data = await res.json() as Record<string, unknown>;
  console.log(`Project: ${config.projectName}`);
  console.log(`Namespace: ${config.namespaceId}`);
  console.log(`Health:`, JSON.stringify(data, null, 2));
}

async function cmdQuery(queryText: string): Promise<void> {
  const config = readConfig();
  if (!config) {
    console.error('✗ No .verifiedstate.json found. Run: verifiedstate init');
    process.exit(1);
  }

  const res = await fetch(`${API_URL}/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      namespace_id: config.namespaceId,
      query_text: queryText,
      limit: 3,
    }),
  });

  if (!res.ok) {
    console.error(`✗ Query failed: ${res.statusText}`);
    process.exit(1);
  }

  const data = await res.json() as { assertions?: Array<{ slot_key?: string; subject?: { label?: string }; predicate?: string; object?: { label?: string }; confidence?: number }> };
  if (!data.assertions?.length) {
    console.log('No results found.');
    return;
  }

  console.log(`\nTop ${data.assertions.length} results:\n`);
  for (const a of data.assertions) {
    console.log(`  ${a.slot_key || 'unknown'}`);
    console.log(`    ${a.subject?.label || ''} ${a.predicate || ''} ${a.object?.label || ''}`);
    console.log(`    Confidence: ${a.confidence ?? 'N/A'}`);
    console.log('');
  }
}

async function cmdStore(content: string): Promise<void> {
  const config = readConfig();
  if (!config) {
    console.error('✗ No .verifiedstate.json found. Run: verifiedstate init');
    process.exit(1);
  }

  const headers = {
    Authorization: `Bearer ${config.apiKey}`,
    'Content-Type': 'application/json',
  };

  // Ingest
  console.log('Ingesting...');
  const ingestRes = await fetch(`${API_URL}/ingest`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      namespace_id: config.namespaceId,
      content,
      source_type: 'cli_input',
    }),
  });

  if (!ingestRes.ok) {
    console.error(`✗ Ingest failed: ${ingestRes.statusText}`);
    process.exit(1);
  }

  const ingest = await ingestRes.json() as { artifact_id: string };

  // Extract
  console.log('Extracting assertions...');
  const extractRes = await fetch(`${API_URL}/extract`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      namespace_id: config.namespaceId,
      artifact_id: ingest.artifact_id,
    }),
  });

  if (!extractRes.ok) {
    console.error(`✗ Extract failed: ${extractRes.statusText}`);
    process.exit(1);
  }

  const extract = await extractRes.json() as { assertion_ids?: string[] };

  // Verify first assertion
  if (extract.assertion_ids?.length) {
    console.log('Verifying...');
    const verifyRes = await fetch(`${API_URL}/verify`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        namespace_id: config.namespaceId,
        assertion_id: extract.assertion_ids[0],
      }),
    });

    if (verifyRes.ok) {
      const receipt = await verifyRes.json() as { receipt_id?: string; status?: string; final_confidence?: number };
      console.log(`\n✓ Stored and verified`);
      console.log(`  Receipt: ${receipt.receipt_id}`);
      console.log(`  Status: ${receipt.status}`);
      console.log(`  Confidence: ${receipt.final_confidence}`);
    } else {
      console.log(`✓ Stored (verification returned ${verifyRes.status})`);
    }
  } else {
    console.log('✓ Stored (no assertions extracted)');
  }
}

function cmdReset(): void {
  try {
    fs.unlinkSync(CONFIG_FILE);
    console.log('✓ Cleared .verifiedstate.json');
  } catch {
    console.log('No .verifiedstate.json to clear.');
  }
}

async function cmdSessionStart(): Promise<void> {
  const config = readConfig();
  if (!config) {
    console.error('✗ No .verifiedstate.json found. Run: verifiedstate init');
    process.exit(1);
  }
  const context = await onSessionStart(config);
  console.log('✓ Session context written to .verifiedstate-context.md');
  console.log(`  ${context.split('\n').length} lines of context loaded`);
}

async function cmdSessionEnd(logFile?: string): Promise<void> {
  const config = readConfig();
  if (!config) {
    console.error('✗ No .verifiedstate.json found. Run: verifiedstate init');
    process.exit(1);
  }

  let sessionLog = '';
  if (logFile) {
    sessionLog = fs.readFileSync(logFile, 'utf-8');
  } else {
    console.error('Usage: verifiedstate session-end <session-log-file>');
    process.exit(1);
  }

  const result = await onSessionEnd(sessionLog, config);
  console.log('✓ Session decisions stored');
  console.log(`  Assertions extracted: ${result.assertionsCreated}`);
}

// ── Flag parser ────────────────────────────────────────────────────

function parseFlags(args: string[]): Record<string, string> {
  const flags: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i]?.startsWith('--')) {
      const key = args[i]!.slice(2);
      const val = args[i + 1] && !args[i + 1]!.startsWith('--') ? args[i + 1]! : 'true';
      flags[key] = val;
      if (val !== 'true') i++;
    }
  }
  return flags;
}

// ── Meter commands ─────────────────────────────────────────────────

async function cmdMeter(meterArgs: string[]): Promise<void> {
  const config = readConfig();
  if (!config) {
    console.error('✗ No .verifiedstate.json found. Run: verifiedstate init');
    process.exit(1);
  }

  const subcommand = meterArgs[0];
  const headers = {
    Authorization: `Bearer ${config.apiKey}`,
    'Content-Type': 'application/json',
  };

  switch (subcommand) {
    case 'authorize': {
      const flags = parseFlags(meterArgs.slice(1));
      if (!flags.agent || !flags.budget) {
        console.error('Usage: verifiedstate meter authorize --agent <agent_id> --budget <dollars>');
        process.exit(1);
      }
      const cents = Math.round(parseFloat(flags.budget) * 100);
      const scope: Record<string, string[]> = {};
      if (flags.providers) scope.allowed_providers = flags.providers.split(',');
      if (flags.classes) scope.allowed_endpoint_classes = flags.classes.split(',');

      const res = await fetch(`${API_URL}/meter/capabilities`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          namespace_id: config.namespaceId,
          authorized_agent_id: flags.agent,
          max_budget_cents: cents,
          currency: flags.currency || 'USD',
          scope: Object.keys(scope).length ? scope : undefined,
          expires_at: flags.expires,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Unknown error' })) as { error?: string };
        console.error(`✗ Authorize failed: ${err.error || res.statusText}`);
        process.exit(1);
      }

      const data = await res.json() as {
        capability_id: string;
        max_budget_cents: number;
        issuer_signature?: string;
        expires_at?: string;
      };
      console.log(`✓ Capability created`);
      console.log(`  ID:        ${data.capability_id}`);
      console.log(`  Agent:     ${flags.agent}`);
      console.log(`  Budget:    $${(data.max_budget_cents / 100).toFixed(2)}`);
      if (data.expires_at) console.log(`  Expires:   ${data.expires_at}`);
      if (data.issuer_signature) console.log(`  Signature: ${data.issuer_signature.slice(0, 8)}...${data.issuer_signature.slice(-4)}`);
      break;
    }

    case 'spend': {
      const flags = parseFlags(meterArgs.slice(1));
      if (!flags.actor || !flags.provider || !flags.cost || !flags.unit || !flags.quantity) {
        console.error('Usage: verifiedstate meter spend --actor <id> --provider <id> --cost <dollars> --unit <unit> --quantity <n>');
        process.exit(1);
      }
      const costCents = Math.round(parseFloat(flags.cost) * 100);

      const res = await fetch(`${API_URL}/meter/spend`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          namespace_id: config.namespaceId,
          actor_id: flags.actor,
          provider_id: flags.provider,
          cost_cents: costCents,
          usage_unit: flags.unit,
          usage_quantity: parseFloat(flags.quantity),
          capability_id: flags.capability,
          task_id: flags.task,
          endpoint_class: flags.class,
          occurred_at: flags.at || new Date().toISOString(),
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Unknown error' })) as { error?: string };
        console.error(`✗ Spend failed: ${err.error || res.statusText}`);
        process.exit(1);
      }

      const data = await res.json() as {
        receipt_id: string;
        receipt_hash: string;
        status: string;
        capability_remaining_cents?: number | null;
        signed_at: string;
      };
      console.log(`✓ Receipt signed`);
      console.log(`  ID:        ${data.receipt_id}`);
      console.log(`  Hash:      ${data.receipt_hash}`);
      console.log(`  Cost:      $${(costCents / 100).toFixed(2)}`);
      console.log(`  Status:    ${data.status}`);
      if (data.capability_remaining_cents != null) {
        console.log(`  Remaining: $${(data.capability_remaining_cents / 100).toFixed(2)}`);
      }
      break;
    }

    case 'budget': {
      const capId = meterArgs[1];
      if (!capId) {
        console.error('Usage: verifiedstate meter budget <capability_id>');
        process.exit(1);
      }

      const res = await fetch(`${API_URL}/meter/budget/${capId}`, {
        headers,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Unknown error' })) as { error?: string };
        console.error(`✗ Budget lookup failed: ${err.error || res.statusText}`);
        process.exit(1);
      }

      const data = await res.json() as {
        capability_id: string;
        status: string;
        max_budget_cents: number;
        spent_cents: number;
        remaining_cents: number;
        receipt_count: number;
        expires_at: string | null;
        children?: Array<{ capability_id: string; authorized_agent_id: string; max_budget_cents: number; spent_cents: number; status: string }>;
      };
      console.log(`Capability: ${data.capability_id}`);
      console.log(`Status:     ${data.status}`);
      console.log(`Budget:     $${(data.max_budget_cents / 100).toFixed(2)}`);
      console.log(`Spent:      $${(data.spent_cents / 100).toFixed(2)}`);
      console.log(`Remaining:  $${(data.remaining_cents / 100).toFixed(2)}`);
      console.log(`Receipts:   ${data.receipt_count}`);
      if (data.expires_at) console.log(`Expires:    ${data.expires_at}`);
      if (data.children?.length) {
        console.log(`\nChildren:`);
        for (const c of data.children) {
          console.log(`  ${c.capability_id}  ${c.authorized_agent_id}  $${(c.max_budget_cents / 100).toFixed(2)} budget  $${(c.spent_cents / 100).toFixed(2)} spent  ${c.status}`);
        }
      }
      break;
    }

    case 'verify': {
      const rctId = meterArgs[1];
      if (!rctId) {
        console.error('Usage: verifiedstate meter verify <receipt_id>');
        process.exit(1);
      }

      const res = await fetch(`${API_URL}/meter/receipts/${rctId}/verify`, {
        headers,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Unknown error' })) as { error?: string };
        console.error(`✗ Verify failed: ${err.error || res.statusText}`);
        process.exit(1);
      }

      const data = await res.json() as {
        receipt_id: string;
        verified: boolean;
        checks: {
          hash_integrity: boolean;
          signature_valid: boolean;
          chain_continuity: boolean;
          merkle_inclusion: boolean | null;
          settlement_id?: string | null;
        };
      };
      console.log(`Receipt: ${data.receipt_id}\n`);
      const checks: [string, boolean | null][] = [
        ['Hash Integrity', data.checks.hash_integrity],
        ['Signature Valid', data.checks.signature_valid],
        ['Chain Continuity', data.checks.chain_continuity],
        ['Merkle Inclusion', data.checks.merkle_inclusion],
      ];
      for (const [name, passed] of checks) {
        if (passed === null || passed === undefined) {
          console.log(`  - ${name.padEnd(20)} N/A`);
          continue;
        }
        const mark = passed ? '✓' : '✗';
        const label = passed ? 'PASS' : 'FAIL';
        const extra = name === 'Merkle Inclusion' && data.checks.settlement_id ? `  (${data.checks.settlement_id})` : '';
        console.log(`  ${mark} ${name.padEnd(20)} ${label}${extra}`);
      }
      console.log(`\n  Result: ${data.verified ? 'VERIFIED' : 'FAILED'}`);
      process.exit(data.verified ? 0 : 1);
      break;
    }

    case 'settle': {
      const flags = parseFlags(meterArgs.slice(1));
      if (!flags.capability && !flags.task) {
        console.error('Usage: verifiedstate meter settle --capability <id> or --task <id>');
        process.exit(1);
      }

      const res = await fetch(`${API_URL}/meter/settle`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          namespace_id: config.namespaceId,
          capability_id: flags.capability,
          task_id: flags.task,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Unknown error' })) as { error?: string };
        console.error(`✗ Settlement failed: ${err.error || res.statusText}`);
        process.exit(1);
      }

      const data = await res.json() as {
        settlement_id: string;
        total_cost_cents: number;
        receipt_count: number;
        merkle_root: string;
        status: string;
      };
      console.log(`✓ Settlement finalized`);
      console.log(`  ID:           ${data.settlement_id}`);
      console.log(`  Receipts:     ${data.receipt_count}`);
      console.log(`  Total:        $${(data.total_cost_cents / 100).toFixed(2)}`);
      console.log(`  Merkle Root:  ${data.merkle_root}`);
      console.log(`  Status:       ${data.status}`);
      break;
    }

    case 'receipts': {
      const flags = parseFlags(meterArgs.slice(1));
      const params = new URLSearchParams();
      params.set('namespace_id', config.namespaceId);
      if (flags.capability) params.set('capability_id', flags.capability);
      if (flags.task) params.set('task_id', flags.task);
      if (flags.actor) params.set('actor_id', flags.actor);
      if (flags.provider) params.set('provider_id', flags.provider);
      if (flags.status) params.set('status', flags.status);
      if (flags.since) params.set('since', flags.since);
      if (flags.until) params.set('until', flags.until);
      if (flags.limit) params.set('limit', flags.limit);

      const res = await fetch(`${API_URL}/meter/receipts?${params.toString()}`, {
        headers,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Unknown error' })) as { error?: string };
        console.error(`✗ Receipts query failed: ${err.error || res.statusText}`);
        process.exit(1);
      }

      const result = await res.json() as {
        data: Array<{
          receipt_id: string;
          actor_id: string;
          provider_id: string;
          cost_cents: number;
          status: string;
          occurred_at: string;
        }>;
        total: number;
        limit: number;
        offset: number;
      };

      if (flags.json === 'true') {
        console.log(JSON.stringify(result, null, 2));
      } else {
        if (!result.data?.length) {
          console.log('No receipts found.');
          break;
        }
        console.log(`${'Receipt'.padEnd(22)} ${'Actor'.padEnd(16)} ${'Provider'.padEnd(14)} ${'Cost'.padEnd(10)} ${'Status'.padEnd(12)} Occurred`);
        console.log('─'.repeat(100));
        for (const r of result.data) {
          console.log(
            `${r.receipt_id.padEnd(22)} ${r.actor_id.padEnd(16)} ${r.provider_id.padEnd(14)} ${'$' + (r.cost_cents / 100).toFixed(2).padStart(8)} ${r.status.padEnd(12)} ${r.occurred_at}`
          );
        }
        console.log(`\n${result.data.length} of ${result.total} receipts shown.`);
      }
      break;
    }

    default:
      console.log(`
Proof Meter commands:

  meter authorize   Create a spending capability for an agent
  meter spend       Record a metered spend with signed receipt
  meter budget      Check remaining budget for a capability
  meter verify      Cryptographically verify a receipt
  meter settle      Settle all receipts for a capability or task
  meter receipts    List and filter receipts

Examples:
  verifiedstate meter authorize --agent agent-alpha --budget 10.00
  verifiedstate meter spend --actor agent-alpha --provider openai --cost 0.45 --unit tokens --quantity 1500
  verifiedstate meter budget cap_xxx
  verifiedstate meter verify rct_xxx
  verifiedstate meter settle --capability cap_xxx
  verifiedstate meter receipts --capability cap_xxx --json
`);
  }
}

// ── Main ────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const command = args[0];

(async () => {
  try {
    switch (command) {
      case 'init':
        await cmdInit();
        break;
      case 'status':
        await cmdStatus();
        break;
      case 'query':
        if (!args[1]) {
          console.error('Usage: verifiedstate query "your question"');
          process.exit(1);
        }
        await cmdQuery(args[1]);
        break;
      case 'store':
        if (!args[1]) {
          console.error('Usage: verifiedstate store "decision text"');
          process.exit(1);
        }
        await cmdStore(args[1]);
        break;
      case 'reset':
        cmdReset();
        break;
      case 'session-start':
        await cmdSessionStart();
        break;
      case 'session-end':
        await cmdSessionEnd(args[1]);
        break;
      case 'meter':
        await cmdMeter(args.slice(1));
        break;
      case 'import': {
        const importFlags = parseFlags(args.slice(1));
        const importPath = args.find((a, i) => i > 0 && !a.startsWith('-') && (i === 1 || !args[i - 1]?.startsWith('--')));
        if (!importPath) {
          console.error('Usage: verifiedstate import <path> --namespace <ns> [--source-type <type>] [--dry-run] [--resume] [--rate <n>] [--max-size <bytes>] [--no-recursive]');
          process.exit(1);
        }
        const config = readConfig();
        const apiKey = importFlags['api-key'] || config?.apiKey || process.env.VERIFIEDSTATE_API_KEY;
        const namespace = importFlags.namespace || importFlags.n || config?.namespaceId;
        if (!apiKey) {
          console.error('✗ No API key. Set --api-key, .verifiedstate.json, or VERIFIEDSTATE_API_KEY env var.');
          process.exit(1);
        }
        if (!namespace) {
          console.error('✗ No namespace. Set --namespace or run verifiedstate init first.');
          process.exit(1);
        }
        const importOpts: ImportOptions = {
          namespace,
          apiKey,
          sourceType: importFlags['source-type'],
          dryRun: importFlags['dry-run'] === 'true',
          resume: importFlags['resume'] === 'true',
          recursive: importFlags['no-recursive'] !== 'true',
          rate: importFlags['rate'] ? parseInt(importFlags['rate'], 10) : undefined,
          maxSize: importFlags['max-size'] ? parseInt(importFlags['max-size'], 10) : undefined,
        };
        await runImport(importPath, importOpts);
        break;
      }
      default:
        console.log(`
VerifiedState CLI — zero-friction verified agent memory

Commands:
  init             Interactive setup — provisions API key, namespace, and MCP config
  status           Show project health and usage stats
  query "text"     Query memory with natural language
  store "text"     Store and verify a decision
  reset            Clear local .verifiedstate.json config
  session-start    Fetch context for a new Claude Code session
  session-end <f>  Store session decisions from a log file
  import <path>    Bulk import files into verified memory

Proof Meter:
  meter authorize  Create a spending capability for an agent
  meter spend      Record a metered spend with signed receipt
  meter budget     Check remaining budget for a capability
  meter verify     Cryptographically verify a receipt
  meter settle     Settle all receipts for a capability or task
  meter receipts   List and filter receipts

Get started:
  npx @verifiedstate/cli init
`);
    }
  } catch (err) {
    console.error('Error:', (err as Error).message);
    process.exit(1);
  }
})();
