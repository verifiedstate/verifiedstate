import { VerifiedStateClient } from '@verifiedstate/sdk';
import type { ClientOptions, IngestResult, ExtractResult, VerifyResult, QueryResult, Assertion } from '@verifiedstate/sdk';

export interface CrewaiOptions extends ClientOptions {
  namespaceId: string;
}

/**
 * VerifiedState integration for CrewAI.
 *
 * Implements CrewAI's memory interface pattern: save(), search(), reset().
 * Use as the memory backend for any CrewAI Crew.
 *
 * @example
 * const memory = new VerifiedStateCrewaiMemory({
 *   apiKey: process.env.VERIFIEDSTATE_API_KEY!,
 *   namespaceId: 'my-crew',
 * });
 * await memory.save("User prefers dark mode");
 * const results = await memory.search("user preferences");
 */
export class VerifiedStateCrewaiMemory {
  private client: VerifiedStateClient;
  private namespaceId: string;

  constructor(options: CrewaiOptions) {
    this.client = new VerifiedStateClient(options);
    this.namespaceId = options.namespaceId;
  }

  /** CrewAI memory interface — save a piece of information to verified memory. */
  async save(content: string, metadata?: { agentId?: string; taskId?: string }): Promise<{ artifact: IngestResult; assertions: ExtractResult }> {
    const artifact = await this.client.ingest({
      namespace_id: this.namespaceId,
      content,
      source_type: 'crewai_agent',
      source_id: metadata?.agentId,
    });
    const assertions = await this.client.extract({
      namespace_id: this.namespaceId,
      artifact_id: artifact.artifact_id,
    });
    return { artifact, assertions };
  }

  /** CrewAI memory interface — search verified memory for relevant facts. */
  async search(query: string, limit = 5): Promise<Array<{ text: string; score: number; status: string }>> {
    const result = await this.client.query({
      namespace_id: this.namespaceId,
      query_text: query,
      limit,
      mode: 'current',
    });
    return result.assertions.map((a: Assertion) => ({
      text: formatAssertion(a),
      score: a.finalScore ?? a.confidence,
      status: a.status,
    }));
  }

  /** CrewAI memory interface — reset is a no-op (assertions are append-only). */
  async reset(): Promise<void> {
    // Assertions are append-only by design; reset is intentionally a no-op.
  }

  /** Store content directly. */
  async store(content: string, sourceId?: string): Promise<IngestResult> {
    return this.client.ingest({
      namespace_id: this.namespaceId,
      content,
      source_type: 'crewai_agent',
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

/** @deprecated Use VerifiedStateCrewaiMemory instead */
export const VerifiedStateCrewai = VerifiedStateCrewaiMemory;

export default VerifiedStateCrewaiMemory;
