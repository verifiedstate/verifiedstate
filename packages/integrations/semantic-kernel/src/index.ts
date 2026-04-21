import { VerifiedStateClient } from '@verifiedstate/sdk';
import type { ClientOptions, IngestResult, ExtractResult, VerifyResult, QueryResult } from '@verifiedstate/sdk';

export interface SemanticKernelOptions extends ClientOptions {
  namespaceId: string;
}

/**
 * VerifiedState integration for Semantic Kernel.
 * Semantic Kernel Has Semantic Memory. It Doesn't Have Proof of Memory.
 *
 * Wraps the core SDK with Semantic Kernel-specific defaults and source typing.
 */
export class VerifiedStateSemanticKernel {
  private client: VerifiedStateClient;
  private namespaceId: string;

  constructor(options: SemanticKernelOptions) {
    this.client = new VerifiedStateClient(options);
    this.namespaceId = options.namespaceId;
  }

  /** Store content from a Semantic Kernel agent and create an artifact with spans. */
  async store(content: string, sourceId?: string): Promise<IngestResult> {
    return this.client.ingest({
      namespace_id: this.namespaceId,
      content,
      source_type: 'semantic_kernel_agent',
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

export default VerifiedStateSemanticKernel;
