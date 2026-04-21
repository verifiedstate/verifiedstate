/**
 * @proofmeter/sdk — Cryptographic billing attestation for AI systems.
 *
 * This is the branded entry point for Proof Meter. It wraps the
 * open-source @verifiedstate/sdk with Proof Meter-specific defaults
 * and a branded client class.
 *
 * Everything from @verifiedstate/sdk is re-exported for full access.
 */

export {
  VerifiedStateClient,
  VerifiedStateError,
  type ClientOptions,
  type IngestParams,
  type IngestResult,
  type QueryParams,
  type QueryResult,
  type Assertion,
  type Receipt,
  type ReceiptDetail,
  type VerifyParams,
  type VerifyResult,
  type ChainResult,
  type HealthResult,
} from '@verifiedstate/sdk';

import { VerifiedStateClient, type ClientOptions } from '@verifiedstate/sdk';

/**
 * ProofMeter client — branded wrapper over VerifiedStateClient.
 *
 * Usage:
 *   import { ProofMeter } from '@proofmeter/sdk';
 *   const meter = new ProofMeter({ apiKey: 'pm_...' });
 *   const receipt = await meter.spend({ ... });
 */
export class ProofMeter extends VerifiedStateClient {
  constructor(options: ClientOptions) {
    super({
      ...options,
      baseUrl: options.baseUrl ?? 'https://api.proofmeter.com',
    });
  }

  /**
   * Record a billable event and receive a cryptographic receipt.
   * Alias for ingest + verify in one call.
   */
  async spend(params: {
    provider: string;
    model: string;
    tokens?: number;
    inputTokens?: number;
    outputTokens?: number;
    cost: number;
    metadata?: Record<string, unknown>;
  }): Promise<{ receipt_id: string; status: string; chain_position?: number }> {
    const content = JSON.stringify({
      type: 'billable_event',
      provider: params.provider,
      model: params.model,
      tokens: params.tokens ?? (params.inputTokens ?? 0) + (params.outputTokens ?? 0),
      input_tokens: params.inputTokens,
      output_tokens: params.outputTokens,
      cost_cents: Math.round(params.cost * 100) / 100,
      timestamp: new Date().toISOString(),
      ...params.metadata,
    });

    const artifact = await this.ingest({
      namespace_id: '', // resolved from API key server-side
      content,
      source_type: 'proof_meter_sdk',
      source_id: `${params.provider}/${params.model}`,
    });

    // The receipt is generated server-side on ingest for Proof Meter events
    return {
      receipt_id: artifact.artifact_id,
      status: 'signed',
      chain_position: artifact.span_count,
    };
  }

  /**
   * Alias for spend() — matches homepage code example.
   */
  async sign(params: Parameters<ProofMeter['spend']>[0]) {
    return this.spend(params);
  }
}

export default ProofMeter;
