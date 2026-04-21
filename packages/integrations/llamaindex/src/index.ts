import { VerifiedStateClient } from '@verifiedstate/sdk';
import type { ClientOptions, IngestResult, ExtractResult, VerifyResult, QueryResult, Assertion } from '@verifiedstate/sdk';

export interface LlamaindexOptions extends ClientOptions {
  namespaceId: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

/**
 * VerifiedState integration for LlamaIndex.
 *
 * Implements a ChatMemoryBuffer-compatible interface: put(), get(),
 * getAll(), and reset(). Use as a verified memory backend for any
 * LlamaIndex chat engine or agent.
 *
 * @example
 * const memory = new VerifiedStateLlamaindexMemory({
 *   apiKey: process.env.VERIFIEDSTATE_API_KEY!,
 *   namespaceId: 'my-project',
 * });
 * await memory.put({ role: 'user', content: 'Our deadline is Friday' });
 * const relevant = await memory.get('What is the deadline?');
 */
export class VerifiedStateLlamaindexMemory {
  private client: VerifiedStateClient;
  private namespaceId: string;

  constructor(options: LlamaindexOptions) {
    this.client = new VerifiedStateClient(options);
    this.namespaceId = options.namespaceId;
  }

  /** LlamaIndex ChatMemoryBuffer interface — store a chat message. */
  async put(message: ChatMessage): Promise<void> {
    const artifact = await this.client.ingest({
      namespace_id: this.namespaceId,
      content: `${message.role}: ${message.content}`,
      source_type: 'llamaindex_agent',
    });
    await this.client.extract({
      namespace_id: this.namespaceId,
      artifact_id: artifact.artifact_id,
    });
  }

  /** LlamaIndex ChatMemoryBuffer interface — retrieve relevant messages. */
  async get(query?: string, limit = 5): Promise<ChatMessage[]> {
    if (!query) return this.getAll(limit);

    const result = await this.client.query({
      namespace_id: this.namespaceId,
      query_text: query,
      limit,
      mode: 'current',
    });
    return result.assertions.map((a: Assertion) => ({
      role: 'assistant' as const,
      content: `[${a.status}] ${formatAssertion(a)}`,
    }));
  }

  /** LlamaIndex ChatMemoryBuffer interface — get recent messages. */
  async getAll(limit = 10): Promise<ChatMessage[]> {
    const result = await this.client.query({
      namespace_id: this.namespaceId,
      limit,
      mode: 'current',
    });
    return result.assertions.map((a: Assertion) => ({
      role: 'assistant' as const,
      content: `[${a.status}] ${formatAssertion(a)}`,
    }));
  }

  /** LlamaIndex ChatMemoryBuffer interface — reset is a no-op (append-only). */
  async reset(): Promise<void> {
    // Assertions are append-only by design; reset is intentionally a no-op.
  }

  /** Store content directly. */
  async store(content: string, sourceId?: string): Promise<IngestResult> {
    return this.client.ingest({
      namespace_id: this.namespaceId,
      content,
      source_type: 'llamaindex_agent',
      source_id: sourceId,
    });
  }

  /** Extract structured assertions from a stored artifact. */
  async extract(artifactId: string): Promise<ExtractResult> {
    return this.client.extract({
      namespace_id: this.namespaceId,
      artifact_id: artifactId,
    });
  }

  /** Verify an assertion and produce a signed receipt. */
  async verify(assertionId: string): Promise<VerifyResult> {
    return this.client.verify({
      assertion_id: assertionId,
      namespace_id: this.namespaceId,
    });
  }

  /** Store, extract, and verify in one call. */
  async storeAndVerify(content: string, sourceId?: string): Promise<{ artifact: IngestResult; assertions: ExtractResult; receipts: VerifyResult[] }> {
    const artifact = await this.store(content, sourceId);
    const assertions = await this.extract(artifact.artifact_id);
    const receipts: VerifyResult[] = [];
    for (const id of assertions.assertion_ids) {
      receipts.push(await this.verify(id));
    }
    return { artifact, assertions, receipts };
  }

  /** Query verified memory with natural language. */
  async query(queryText: string, limit = 10): Promise<QueryResult> {
    return this.client.query({
      namespace_id: this.namespaceId,
      query_text: queryText,
      limit,
    });
  }

  /** Get memory health for the namespace. */
  async health() {
    return this.client.health(this.namespaceId);
  }
}

function formatAssertion(a: Assertion): string {
  const subj = typeof a.subject === 'object' ? (a.subject as Record<string, unknown>).label ?? JSON.stringify(a.subject) : String(a.subject);
  const obj = typeof a.object === 'object' ? (a.object as Record<string, unknown>).label ?? JSON.stringify(a.object) : String(a.object);
  return `${subj} ${a.predicate} ${obj}`;
}

/** @deprecated Use VerifiedStateLlamaindexMemory instead */
export const VerifiedStateLlamaindex = VerifiedStateLlamaindexMemory;

export default VerifiedStateLlamaindexMemory;
