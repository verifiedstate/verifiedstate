import { VerifiedStateClient } from '@verifiedstate/sdk';
import type { ClientOptions, IngestResult, ExtractResult, VerifyResult, QueryResult } from '@verifiedstate/sdk';

export interface VercelAiOptions extends ClientOptions {
  namespaceId: string;
}

/**
 * VerifiedState integration for Vercel AI SDK.
 * Vercel AI SDK Is Stateless. Your Users Aren't.
 *
 * Wraps the core SDK with Vercel AI SDK-specific defaults and source typing.
 */
export class VerifiedStateVercelAi {
  private client: VerifiedStateClient;
  private namespaceId: string;

  constructor(options: VercelAiOptions) {
    this.client = new VerifiedStateClient(options);
    this.namespaceId = options.namespaceId;
  }

  /** Store content from a Vercel AI SDK agent and create an artifact with spans. */
  async store(content: string, sourceId?: string): Promise<IngestResult> {
    return this.client.ingest({
      namespace_id: this.namespaceId,
      content,
      source_type: 'vercel_ai_agent',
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

  /** Store, extract, and verify in one call. Returns the verification receipt. */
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

export default VerifiedStateVercelAi;
