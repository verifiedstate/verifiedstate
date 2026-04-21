#!/usr/bin/env node

import { runBenchmark } from './runner.js';
import type { BenchmarkResult } from './runner.js';
import type { MemorySystemAdapter } from './adapter.js';
import type { Fixture } from './fixtures/index.js';
import { writeFileSync } from 'node:fs';

// ── Argument parsing ────────────────────────────────────────────────

interface CliArgs {
  adapter: string;
  apiKey?: string;
  namespace?: string;
  baseUrl?: string;
  category?: Fixture['category'][];
  output: 'table' | 'json' | 'markdown';
  verbose: boolean;
  save?: string;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    adapter: 'verifiedstate',
    output: 'table',
    verbose: false,
  };

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];

    switch (arg) {
      case '--adapter':
        args.adapter = next;
        i++;
        break;
      case '--api-key':
        args.apiKey = next;
        i++;
        break;
      case '--namespace':
        args.namespace = next;
        i++;
        break;
      case '--base-url':
        args.baseUrl = next;
        i++;
        break;
      case '--category': {
        const cats = next.split(',') as Fixture['category'][];
        args.category = cats;
        i++;
        break;
      }
      case '--output':
        args.output = next as 'table' | 'json' | 'markdown';
        i++;
        break;
      case '--verbose':
        args.verbose = true;
        break;
      case '--save':
        args.save = next;
        i++;
        break;
      case '--help':
        printHelp();
        process.exit(0);
        break;
      default:
        console.error(`Unknown argument: ${arg}`);
        printHelp();
        process.exit(1);
    }
  }

  return args;
}

function printHelp(): void {
  console.log(`
agent-memory-eval — Open benchmark for AI agent memory systems

Usage:
  agent-memory-eval [options]

Options:
  --adapter <name>       Adapter to use (default: verifiedstate)
  --api-key <key>        API key (or set VERIFIEDSTATE_API_KEY env var)
  --namespace <id>       Namespace ID (or set VERIFIEDSTATE_NAMESPACE_ID env var)
  --base-url <url>       Base URL override
  --category <list>      Comma-separated categories: temporal,conflict,multihop,abstention,provenance
  --output <format>      Output format: table, json, markdown (default: table)
  --verbose              Print per-fixture results during run
  --save <path>          Save JSON results to file
  --help                 Show this help message

Examples:
  agent-memory-eval --api-key sk-xxx --namespace ns_bench --verbose
  agent-memory-eval --category temporal,conflict --output markdown
  agent-memory-eval --adapter verifiedstate --save results.json
`);
}

// ── Adapter loader ──────────────────────────────────────────────────

async function loadAdapter(args: CliArgs): Promise<MemorySystemAdapter> {
  switch (args.adapter) {
    case 'verifiedstate': {
      const { VerifiedStateAdapter } = await import('./adapters/verifiedstate.js');
      return new VerifiedStateAdapter({
        apiKey: args.apiKey,
        namespaceId: args.namespace,
        baseUrl: args.baseUrl,
      });
    }
    default: {
      // Try loading a custom adapter module from a path
      try {
        const mod = await import(args.adapter);
        const AdapterClass = mod.default ?? mod[Object.keys(mod)[0]];
        if (typeof AdapterClass === 'function') {
          return new AdapterClass({
            apiKey: args.apiKey,
            namespaceId: args.namespace,
            baseUrl: args.baseUrl,
          }) as MemorySystemAdapter;
        }
        throw new Error(`Module ${args.adapter} does not export a valid adapter class`);
      } catch (err) {
        throw new Error(
          `Unknown adapter "${args.adapter}". Built-in adapters: verifiedstate. ` +
          `Or provide a path to a custom adapter module. (${err instanceof Error ? err.message : err})`,
        );
      }
    }
  }
}

// ── Output formatters ───────────────────────────────────────────────

function formatTable(result: BenchmarkResult): string {
  const lines: string[] = [];
  const divider = '─'.repeat(78);

  lines.push('');
  lines.push(`  Agent Memory Benchmark Results`);
  lines.push(`  Adapter: ${result.adapter_name} v${result.adapter_version}`);
  lines.push(`  Run at:  ${result.timestamp}`);
  lines.push('');
  lines.push(divider);
  lines.push(`  ${'Category'.padEnd(16)} ${'Passed'.padEnd(10)} ${'Total'.padEnd(10)} ${'Score'.padEnd(10)}`);
  lines.push(divider);

  for (const cs of result.categories) {
    const pct = `${(cs.score * 100).toFixed(1)}%`;
    lines.push(`  ${cs.category.padEnd(16)} ${String(cs.passed).padEnd(10)} ${String(cs.total).padEnd(10)} ${pct.padEnd(10)}`);
  }

  lines.push(divider);
  lines.push(`  ${'COMPOSITE'.padEnd(16)} ${''.padEnd(10)} ${''.padEnd(10)} ${(result.composite_score * 100).toFixed(1)}%`);
  lines.push(divider);
  lines.push('');

  // Per-fixture details
  lines.push(`  Fixture Details:`);
  lines.push('');
  for (const fr of result.fixture_results) {
    const icon = fr.passed ? 'PASS' : 'FAIL';
    lines.push(`  [${icon}] ${fr.fixture_id}: ${fr.description}`);
    if (!fr.passed) {
      lines.push(`         ${fr.details}`);
    }
  }

  lines.push('');
  lines.push(`  Total duration: ${result.duration_ms}ms`);
  lines.push('');

  return lines.join('\n');
}

function formatMarkdown(result: BenchmarkResult): string {
  const lines: string[] = [];

  lines.push(`# Agent Memory Benchmark Results`);
  lines.push('');
  lines.push(`**Adapter:** ${result.adapter_name} v${result.adapter_version}`);
  lines.push(`**Run at:** ${result.timestamp}`);
  lines.push(`**Composite Score:** ${(result.composite_score * 100).toFixed(1)}%`);
  lines.push('');
  lines.push(`## Category Scores`);
  lines.push('');
  lines.push(`| Category | Passed | Total | Score |`);
  lines.push(`|----------|--------|-------|-------|`);

  for (const cs of result.categories) {
    lines.push(`| ${cs.category} | ${cs.passed} | ${cs.total} | ${(cs.score * 100).toFixed(1)}% |`);
  }

  lines.push('');
  lines.push(`## Fixture Details`);
  lines.push('');

  for (const fr of result.fixture_results) {
    const icon = fr.passed ? 'PASS' : 'FAIL';
    lines.push(`- **[${icon}]** \`${fr.fixture_id}\`: ${fr.description}`);
    if (!fr.passed) {
      lines.push(`  - ${fr.details}`);
    }
  }

  lines.push('');
  lines.push(`*Duration: ${result.duration_ms}ms*`);
  lines.push('');

  return lines.join('\n');
}

function formatOutput(result: BenchmarkResult, format: 'table' | 'json' | 'markdown'): string {
  switch (format) {
    case 'json':
      return JSON.stringify(result, null, 2);
    case 'markdown':
      return formatMarkdown(result);
    case 'table':
    default:
      return formatTable(result);
  }
}

// ── Main ────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const args = parseArgs(process.argv);

  try {
    const adapter = await loadAdapter(args);

    if (args.verbose) {
      console.log(`Running benchmark with adapter: ${adapter.name} v${adapter.version}`);
    }

    const result = await runBenchmark(adapter, {
      categories: args.category,
      verbose: args.verbose,
    });

    const output = formatOutput(result, args.output);
    console.log(output);

    if (args.save) {
      const json = JSON.stringify(result, null, 2);
      writeFileSync(args.save, json, 'utf-8');
      console.log(`Results saved to ${args.save}`);
    }
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }
}

main();
