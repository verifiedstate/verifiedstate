import { VerifiedStateClient } from '@verifiedstate/sdk';
import type { ClientOptions, IngestResult, ExtractResult, VerifyResult, QueryResult, Assertion } from '@verifiedstate/sdk';

export interface AutogenOptions extends ClientOptions {
  namespaceId: string;
}

/**
 * VerifiedState integration for AutoGen.
 *
 * Implements a teachable agent memory store: teach(), recall(), and
 * forget(). Use as the knowledge backend for AutoGen's teachable
 * agent pattern.
 *
 * @example
 * const memory = new VerifiedStateAutogenMemory({
 *   apiKey: process.env.VERIFIEDSTATE_API_KEY!,
 *   namespaceId: 'my-autogen-crew',
 * });
 * await memory.teach("The deploy window is Tuesdays 2-4pm");
 * const facts = await memory.recall("when can we deploy?");
 */
export class VerifiedStateAutogenMemory {
  private client: VerifiedStateClient;
  private namespaceId: string;

  constructor(options: AutogenOptions) {
    this.client = new VerifiedStateClient(options);
    this.namespaceId = options.namespaceId;
  }

  /** AutoGen teachable agent — teach the agent a new fact. Ingests, extracts, and optionally verifies. */
  async teach(content: string, options?: { verify?: boolean; agentId?: string }): Promise<{ assertionIds: string[]; receipts?: VerifyResult[] }> {
    const artifact = await this.client.ingest({
      namespace_id: this.namespaceId,
      content,
      source_type: 'autogen_agent',
      source_id: options?.agentId,
    });
    const extracted = await this.client.extract({
      namespace_id: this.namespaceId,
      artifact_id: artifact.artifact_id,
    });
    if (options?.verify && extracted.assertion_ids.length > 0) {
      const receipts: VerifyResult[] = [];
      for (const id of extracted.assertion_ids) {
        receipts.push(await this.client.verify({ assertion_id: id, namespace_id: this.namespaceId }));
      }
      return { assertionIds: extracted.assertion_ids, receipts };
    }
    return { assertionIds: extracted.assertion_ids };
  }

  /** AutoGen teachable agent — recall relevant facts for a query. */
  async recall(query: string, limit = 5): Promise<Array<{ text: string; confidence: number; status: string }>> {
    const result = await this.client.query({
      namespace_id: this.namespaceId,
      query_text: query,
      limit,
      mode: 'current',
    });
    return result.assertions.map((a: Assertion) => ({
      text: formatAssertion(a),
      confidence: a.confidence,
      status: a.status,
    }));
  }

  /** AutoGen teachable agent — forget is a no-op (assertions are append-only; use retract for supersession). */
  async forget(): Promise<void> {
    // Assertions are append-only by design; forget is intentionally a no-op.
  }

  /** Store content directly. */
  async store(content: string, sourceId?: string): Promise<IngestResult> {
    return this.client.ingest({
      namespace_id: this.namespaceId,
      content,
      source_type: 'autogen_agent',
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

/** @deprecated Use VerifiedStateAutogenMemory instead */
export const VerifiedStateAutogen = VerifiedStateAutogenMemory;

export default VerifiedStateAutogenMemory;
