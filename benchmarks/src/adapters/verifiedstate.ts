import type { MemorySystemAdapter } from '../adapter.js';

/**
 * VerifiedState adapter — connects the benchmark suite to the
 * VerifiedState memory infrastructure via the official SDK.
 *
 * Environment variables:
 *   VERIFIEDSTATE_API_KEY       — API key for VerifiedState
 *   VERIFIEDSTATE_NAMESPACE_ID  — Namespace to run benchmarks in
 *   VERIFIEDSTATE_BASE_URL      — Optional base URL override
 */

interface VerifiedStateClientLike {
  ingest(params: { namespace_id: string; content: string; source_type: string; source_id?: string }): Promise<{ artifact_id: string; span_count: number }>;
  extract(params: { namespace_id: string; artifact_id: string }): Promise<{ assertions_created: number; assertion_ids: string[] }>;
  verify(params: { assertion_id: string; namespace_id: string }): Promise<{ receipt_id: string; status: string; final_confidence: number; conflicts_found: boolean }>;
  query(params: {
    namespace_id: string;
    query_text?: string;
    query?: { subject?: string; predicate?: string; timeRange?: { from?: string; to?: string }; slotKey?: string };
    limit?: number;
    mode?: 'current' | 'point_in_time' | 'trusted';
    filters?: { status?: string; claim_class?: string; valid_only?: boolean };
  }): Promise<{
    assertions: Array<{ id: string; predicate: string; confidence: number; status: string; slot_key: string; writer_principal: string; [k: string]: unknown }>;
    receipts: Record<string, unknown>;
    total: number;
    answerable: boolean;
    abstention_reason?: string;
    has_conflict?: boolean;
    channels_used: string[];
  }>;
}

class FetchClient implements VerifiedStateClientLike {
  constructor(private apiKey: string, private baseUrl: string) {}
  private async post(path: string, body: unknown): Promise<any> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST', headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.json();
  }
  ingest(p: any) { return this.post('/ingest', p); }
  extract(p: any) { return this.post('/extract', p); }
  verify(p: any) { return this.post('/verify', p); }
  query(p: any) { return this.post('/query', p); }
}

export class VerifiedStateAdapter implements MemorySystemAdapter {
  name = 'VerifiedState';
  version = '1.0.0';

  private client: VerifiedStateClientLike;
  private namespaceId: string;
  private storedIds: Map<string, string[]> = new Map();

  constructor(options?: { apiKey?: string; namespaceId?: string; baseUrl?: string }) {
    const apiKey = options?.apiKey ?? process.env.VERIFIEDSTATE_API_KEY;
    const namespaceId = options?.namespaceId ?? process.env.VERIFIEDSTATE_NAMESPACE_ID;
    const baseUrl = options?.baseUrl ?? process.env.VERIFIEDSTATE_BASE_URL ?? 'https://api.verifiedstate.ai';

    if (!apiKey) throw new Error('VERIFIEDSTATE_API_KEY is required');
    if (!namespaceId) throw new Error('VERIFIEDSTATE_NAMESPACE_ID is required');

    this.namespaceId = namespaceId;

    // Use fetch-based client inline since ESM dynamic import is complex
    this.client = new FetchClient(apiKey, baseUrl);
  }

  async store(params: {
    content: string;
    timestamp: Date;
    source?: string;
    confidence?: number;
  }): Promise<{ id: string }> {
    // 1. Ingest the content as an artifact
    const ingestResult = await this.client.ingest({
      namespace_id: this.namespaceId,
      content: params.content,
      source_type: params.source ?? 'benchmark',
      source_id: `bench-${Date.now()}`,
    });

    // 2. Extract assertions from the artifact
    const extractResult = await this.client.extract({
      namespace_id: this.namespaceId,
      artifact_id: ingestResult.artifact_id,
    });

    // 3. Verify each extracted assertion
    const assertionIds: string[] = [];
    for (const assertionId of extractResult.assertion_ids) {
      await this.client.verify({
        assertion_id: assertionId,
        namespace_id: this.namespaceId,
      });
      assertionIds.push(assertionId);
    }

    // Store assertion IDs keyed by artifact for conflict lookups
    const primaryId = assertionIds[0] ?? ingestResult.artifact_id;
    this.storedIds.set(primaryId, assertionIds);

    return { id: primaryId };
  }

  async query(params: {
    question: string;
    limit?: number;
  }): Promise<{
    answers: Array<{ content: string; confidence: number; source?: string }>;
    abstained: boolean;
    abstention_reason?: string;
  }> {
    const result = await this.client.query({
      namespace_id: this.namespaceId,
      query_text: params.question,
      limit: params.limit ?? 10,
      mode: 'current',
    });

    if (!result.answerable) {
      return {
        answers: [],
        abstained: true,
        abstention_reason: result.abstention_reason ?? 'No matching assertions found',
      };
    }

    return {
      answers: result.assertions.map((a) => ({
        content: a.predicate,
        confidence: a.confidence,
        source: a.writer_principal,
      })),
      abstained: false,
    };
  }

  async queryAt(params: {
    question: string;
    timestamp: Date;
  }): Promise<{
    answers: Array<{ content: string; confidence: number }>;
    abstained: boolean;
  }> {
    const result = await this.client.query({
      namespace_id: this.namespaceId,
      query_text: params.question,
      mode: 'point_in_time',
      query: {
        timeRange: {
          from: params.timestamp.toISOString(),
          to: params.timestamp.toISOString(),
        },
      },
    });

    if (!result.answerable) {
      return { answers: [], abstained: true };
    }

    return {
      answers: result.assertions.map((a) => ({
        content: a.predicate,
        confidence: a.confidence,
      })),
      abstained: false,
    };
  }

  async getConflicts(factId: string): Promise<{
    has_conflict: boolean;
    conflicting_facts?: string[];
  }> {
    // Look up assertion IDs for this fact
    const assertionIds = this.storedIds.get(factId) ?? [factId];

    // Query for assertions with the same slot to find conflicts
    for (const aid of assertionIds) {
      const result = await this.client.query({
        namespace_id: this.namespaceId,
        query: { slotKey: aid },
        mode: 'current',
      });

      if (result.has_conflict) {
        const conflicting = result.assertions
          .filter((a) => a.status === 'disputed' || a.status === 'challenged')
          .map((a) => a.id);
        return {
          has_conflict: true,
          conflicting_facts: conflicting.length > 0 ? conflicting : undefined,
        };
      }
    }

    return { has_conflict: false };
  }

  async reset(): Promise<void> {
    // VerifiedState is append-only — we never delete data.
    // Clear local tracking state only.
    this.storedIds.clear();
  }
}

export default VerifiedStateAdapter;
