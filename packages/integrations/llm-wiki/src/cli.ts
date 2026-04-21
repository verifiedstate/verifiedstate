#!/usr/bin/env node
import { LLMWikiBridge } from './index';

const args = process.argv.slice(2);
const wikiPath = args[0];
const namespace = args.find((_a, i) => args[i - 1] === '--namespace') || 'llm_wiki';
const apiKey = args.find((_a, i) => args[i - 1] === '--api-key') || process.env.VERIFIEDSTATE_API_KEY;
const useStream = args.includes('--stream');

if (!wikiPath) {
  console.log('Usage: vs-wiki-sync <path-to-wiki> --namespace <ns> [--api-key <key>] [--stream]');
  console.log('');
  console.log('Options:');
  console.log('  --namespace <ns>   Target namespace (default: llm_wiki)');
  console.log('  --api-key <key>    API key (default: VERIFIEDSTATE_API_KEY env var)');
  console.log('  --stream           Use async POST /stream instead of sync POST /ingest');
  process.exit(1);
}

if (!apiKey) {
  console.error('Error: API key required. Set VERIFIEDSTATE_API_KEY or pass --api-key.');
  process.exit(1);
}

const bridge = new LLMWikiBridge({
  apiKey,
  wikiPath,
  namespaceId: namespace,
  useStream,
});

bridge.start().catch((err) => {
  console.error('Fatal:', err.message || err);
  process.exit(1);
});
