import { VerifiedStateClient } from '@verifiedstate/sdk';
import type { ClientOptions, IngestResult, ExtractResult, VerifyResult, QueryResult, Assertion } from '@verifiedstate/sdk';

export interface LangchainOptions extends ClientOptions {
  namespaceId: string;
}

/**
 * VerifiedState integration for LangChain.
 *
 * Implements a BaseMemory-compatible interface: loadMemoryVariables(),
 * saveContext(), and clear(). Plug directly into ConversationChain or
 * any LangChain component that accepts a memory object.
 *
 * @example
 * const memory = new VerifiedStateLangchainMemory({
 *   apiKey: process.env.VERIFIEDSTATE_API_KEY!,
 *   namespaceId: 'my-project',
 * });
 * // Use with LangChain
 * const chain = new ConversationChain({ llm, memory });
 */
export class VerifiedStateLangchainMemory {
  private client: VerifiedStateClient;
  private namespaceId: string;
  private memoryKey: string;

  constructor(options: LangchainOptions & { memoryKey?: string }) {
    this.client = new VerifiedStateClient(options);
    this.namespaceId = options.namespaceId;
    this.memoryKey = options.memoryKey ?? 'history';
  }

  /** LangChain BaseMemory interface — returns memory variables for the chain. */
  async loadMemoryVariables(inputs: Record<string, string>): Promise<Record<string, string>> {
    const queryText = Object.values(inputs).join(' ').trim();
    if (!queryText) return { [this.memoryKey]: '' };

    const result = await this.client.query({
      namespace_id: this.namespaceId,
      query_text: queryText,
      limit: 5,
      mode: 'current',
    });

    const lines = result.assertions.map(
      (a: Assertion) => `[${a.status}] ${formatAssertion(a)}`
    );
    return { [this.memoryKey]: lines.join('\n') };
  }

  /** LangChain BaseMemory interface — save input/output context to memory. */
  async saveContext(
    inputValues: Record<string, string>,
    outputValues: Record<string, string>,
  ): Promise<void> {
    const content = [
      ...Object.entries(inputValues).map(([k, v]) => `${k}: ${v}`),
      ...Object.entries(outputValues).map(([k, v]) => `${k}: ${v}`),
    ].join('\n');

    const artifact = await this.client.ingest({
      namespace_id: this.namespaceId,
      content,
      source_type: 'langchain_agent',
    });
    await this.client.extract({
      namespace_id: this.namespaceId,
      artifact_id: artifact.artifact_id,
    });
  }

  /** LangChain BaseMemory interface — clear is a no-op (assertions are append-only). */
  async clear(): Promise<void> {
    // Assertions are append-only by design; clear is intentionally a no-op.
  }

  get memoryKeys(): string[] {
    return [this.memoryKey];
  }

  /** Store content directly. */
  async store(content: string, sourceId?: string): Promise<IngestResult> {
    return this.client.ingest({
      namespace_id: this.namespaceId,
      content,
      source_type: 'langchain_agent',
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

/** @deprecated Use VerifiedStateLangchainMemory instead */
export const VerifiedStateLangchain = VerifiedStateLangchainMemory;

export default VerifiedStateLangchainMemory;
