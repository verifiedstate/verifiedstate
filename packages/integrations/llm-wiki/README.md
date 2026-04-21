# @verifiedstate/llm-wiki

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Beta](https://img.shields.io/badge/status-beta-yellow.svg)]()

Sync your LLM Wiki (Karpathy-style markdown knowledge base) to VerifiedState.

Every wiki page becomes a verified assertion — searchable in 0.01ms, queryable from any MCP client, with automatic conflict detection across your entire knowledge base.

## Quick Start

```bash
npm install @verifiedstate/llm-wiki
```

```typescript
import { LLMWikiBridge } from '@verifiedstate/llm-wiki';

const bridge = new LLMWikiBridge({
  apiKey: 'vs_live_...',
  wikiPath: './my-wiki',
  namespaceId: 'my_knowledge',
});

await bridge.start();
// Your wiki is now verified and queryable
```

## CLI

```bash
vs-wiki-sync ./my-wiki --namespace my_knowledge
```

## What VerifiedState adds to your wiki

| Feature | Plain Wiki | With VerifiedState |
|---------|-----------|-------------------|
| Contradiction detection | Manual | Automatic across all pages |
| Search speed | Linear file scan | 0.01ms zero-hop filter |
| Cross-tool access | Local only | Any MCP client, any agent |
| Verification | None | Ed25519 signed receipts |
| Scale | Breaks at 500+ files | Postgres — scales indefinitely |

## Links

- [VerifiedState](https://verifiedstate.ai)
- [Docs](https://verifiedstate.ai/docs)
- [Integration Page](https://verifiedstate.ai/integrations/llm-wiki)
- [GitHub](https://github.com/verifiedstate)

MIT License
