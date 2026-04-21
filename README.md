# VerifiedState

Cryptographic ledger for AI agent memory. Every memory ingested, every event recorded, every retrieval served — verified and signed.

VerifiedState gives AI agents a tamper-evident memory layer backed by Merkle proofs and SCITT transparency receipts. Agents can ingest memories, query them with confidence scores, and produce cryptographic proof that a specific piece of knowledge existed at a specific point in time.

## Packages

| Package | Description |
|---------|-------------|
| [`@verifiedstate/sdk`](packages/sdk) | TypeScript SDK for the VerifiedState API |
| [`@verifiedstate/mcp`](packages/mcp) | MCP server for AI agents via stdio transport |
| [`@verifiedstate/cli`](packages/cli) | CLI for zero-friction setup and management |
| [`@verifiedstate/sync`](packages/vsync) | Auto-sync CLAUDE.md and .cursorrules across AI tools |
| [`@proof-meter/sdk`](packages/proofmeter-sdk) | Proof Meter SDK for cryptographic receipts |
| [`core`](packages/core) | Core library: crypto, verification, SCITT, event classification |
| [`integrations`](packages/integrations) | Adapters for 20+ AI frameworks |

## Integrations

VerifiedState ships adapters for: Anthropic, OpenAI Agents, LangChain, LangGraph, CrewAI, Google ADK, Haystack, LlamaIndex, Mastra, Vercel AI, Semantic Kernel, AutoGen, Pydantic AI, Dify, n8n, Letta, Goose, Obsidian, and more.

## Quick Start

```bash
npx @verifiedstate/cli init
```

Or install the MCP server directly:

```bash
npx @verifiedstate/mcp
```

### SDK Usage

```typescript
import { VerifiedState } from '@verifiedstate/sdk';

const vs = new VerifiedState({ apiKey: process.env.VS_API_KEY });

// Ingest a memory
await vs.memory.ingest({
  content: 'The deploy target changed from us-east-1 to eu-west-1',
  source: 'slack',
});

// Query with verification
const results = await vs.memory.query({
  query: 'What is the current deploy target?',
});
// Each result includes a confidence score and cryptographic receipt
```

## Architecture

VerifiedState uses a Merkle tree to chain every memory operation into a tamper-evident log. Each entry gets a SCITT-compatible transparency receipt that any party can independently verify.

```
Agent -> Ingest -> Hash -> Merkle Tree -> Receipt
Agent -> Query  -> Retrieve -> Verify -> Confidence Score
```

See [`docs/scitt-compatibility.md`](docs/scitt-compatibility.md) for details on the SCITT integration and [`docs/access-control.md`](docs/access-control.md) for the access control model.

## Schema

Database migrations live in [`schema/`](schema/). The ledger uses PostgreSQL with pgvector for embeddings and advisory locks for chain integrity.

## Testing

```bash
# Run integration tests
cd tests && bash phase1-1-retracted-filter.sh

# Run benchmarks
cd benchmarks && npm test
```

## Proof Meter

[Proof Meter](https://proofmeter.com) is the commercial product built on VerifiedState. It provides a hosted API, browser extension, and embeddable widget for verifying AI-generated claims. The open-source core in this repository is the cryptographic engine that powers it.

## License

[Apache 2.0](LICENSE)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## Security

See [SECURITY.md](SECURITY.md) for reporting vulnerabilities.
