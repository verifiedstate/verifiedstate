// ── Types ────────────────────────────────────────────────────────────

export interface ClientOptions {
  apiKey: string;
  baseUrl?: string;
}

export interface IngestParams {
  namespace_id: string;
  content: string;
  source_type: string;
  source_id?: string;
}

export interface IngestResult {
  artifact_id: string;
  span_count: number;
  r2_stored: boolean;
}

export interface ExtractParams {
  namespace_id: string;
  artifact_id: string;
}

export interface ExtractResult {
  assertions_created: number;
  assertion_ids: string[];
}

export interface VerifyParams {
  assertion_id: string;
  namespace_id: string;
}

export interface VerifyResult {
  receipt_id: string;
  status: string;
  final_confidence: number;
  conflicts_found: boolean;
}

export interface QueryParams {
  namespace_id: string;
  query_text?: string;
  query?: { subject?: string; predicate?: string; timeRange?: { from?: string; to?: string }; slotKey?: string };
  limit?: number;
  mode?: 'current' | 'point_in_time' | 'trusted';
  filters?: { status?: string; claim_class?: string; valid_only?: boolean };
}

export interface Assertion {
  id: string;
  namespace_id: string;
  slot_key: string;
  subject: Record<string, unknown>;
  predicate: string;
  object: Record<string, unknown>;
  claim_class: string;
  confidence: number;
  status: string;
  valid_from: string;
  valid_to: string | null;
  recorded_at: string;
  writer_principal: string;
  finalScore?: number;
}

export interface Receipt {
  id: string;
  assertion_id: string | null;
  status: string;
  confidence: number;
  method_stack: string[];
  verified_at: string;
  signature: string | null;
}

export interface QueryResult {
  assertions: Assertion[];
  receipts: Record<string, Receipt>;
  total: number;
  answerable: boolean;
  abstention_reason?: string;
  has_conflict?: boolean;
  channels_used: string[];
}

export interface ReceiptDetail {
  receipt: Receipt;
  assertion: Assertion | null;
  evidence_spans: Array<{ id: string; normalized_text: string }>;
}

export interface ChainResult {
  writer_principal: string;
  current_hash: string;
  assertion_count: number;
  recent_assertions: Assertion[];
}

export interface CompressParams {
  namespace_id: string;
  artifact_id: string;
}

export interface CompressResult {
  encoded_artifact_id: string;
  compression_ratio: number;
}

export interface DecompressParams {
  namespace_id: string;
  encoded_artifact_id: string;
}

export interface DecompressResult {
  content: string;
  verified: boolean;
}

export interface ChallengeParams {
  assertion_id: string;
  namespace_id: string;
  reason: string;
  counter_evidence?: string;
}

export interface ChallengeResult {
  challenge_id: string;
  status: string;
}

export interface RetractParams {
  assertion_id: string;
  namespace_id: string;
  reason: string;
}

export interface RetractResult {
  retraction_id: string;
  status: string;
}

export interface HealthResult {
  namespace_id: string;
  total_assertions: number;
  verified_count: number;
  disputed_count: number;
  coverage_score: number;
  [key: string]: unknown;
}

// ── Meter Types ─────────────────────────────────────────────────────

export interface MeterAuthorizeParams {
  namespace_id: string;
  authorizedAgentId: string;
  maxBudgetCents: number;
  currency?: string;
  scope?: { allowedProviders?: string[]; allowedEndpointClasses?: string[] };
  expiresAt?: string;
  parentCapabilityId?: string;
  metadata?: Record<string, unknown>;
}

export interface MeterCapability {
  capability_id: string;
  status: string;
  max_budget_cents: number;
  spent_cents: number;
  remaining_cents: number;
  issuer_signature: string;
  created_at: string;
}

export interface MeterDelegateParams {
  authorizedAgentId: string;
  maxBudgetCents: number;
  currency?: string;
  scope?: { allowedProviders?: string[]; allowedEndpointClasses?: string[] };
  expiresAt?: string;
  metadata?: Record<string, unknown>;
}

export interface MeterRevokeResult {
  capability_id: string;
  status: string;
  revoked_at: string;
  children_revoked: number;
}

export interface MeterSpendParams {
  namespace_id: string;
  capabilityId?: string;
  actorId: string;
  providerId: string;
  endpointClass?: string;
  usageUnit: string;
  usageQuantity: number;
  costCents: number;
  occurredAt: string;
  taskId?: string;
  pricingVersion?: string;
  metadata?: Record<string, unknown>;
}

export interface MeterSpendResult {
  receipt_id: string;
  receipt_hash: string;
  prev_hash: string;
  signature: string;
  capability_remaining_cents: number | null;
  status: string;
  signed_at: string;
}

export interface MeterBudgetResult {
  capability_id: string;
  status: string;
  max_budget_cents: number;
  spent_cents: number;
  remaining_cents: number;
  receipt_count: number;
  children: Array<{
    capability_id: string;
    authorized_agent_id: string;
    max_budget_cents: number;
    spent_cents: number;
    status: string;
  }>;
  expires_at: string | null;
}

export interface MeterVerifyResult {
  receipt_id: string;
  verified: boolean;
  checks: {
    hash_integrity: boolean;
    signature_valid: boolean;
    chain_continuity: boolean;
    merkle_inclusion: boolean;
    settlement_id?: string;
  };
}

export interface MeterSettleParams {
  namespace_id: string;
  capabilityId?: string;
  taskId?: string;
}

export interface MeterSettleResult {
  settlement_id: string;
  merkle_root: string;
  total_cost_cents: number;
  receipt_count: number;
  signature: string;
  status: string;
}

export interface MeterReceiptsParams {
  namespace_id: string;
  capabilityId?: string;
  taskId?: string;
  actorId?: string;
  providerId?: string;
  status?: string;
  since?: string;
  until?: string;
  limit?: number;
  offset?: number;
}

export interface MeterReceiptsResult {
  data: Array<Record<string, unknown>>;
  total: number;
  limit: number;
  offset: number;
}

// ── Delta / Subscription Types ───────────────────────────────────────

export interface SubscriptionConfig {
  channel: string;
  namespace_id: string;
  current_seq: number;
  realtime_url: string;
}

export interface SyncResponse {
  namespace_id: string;
  since_seq: number;
  current_seq: number;
  missed: number;
  too_far_behind?: boolean;
  deltas: Array<Record<string, unknown>>;
}

export interface FilterResponse {
  filter: string;
  filter_bits: number;
  num_hashes: number;
  slot_count: number;
  generated_at: string;
  ttl_seconds: number;
}

export interface CurrentStateResponse {
  namespace_id: string;
  seq: number;
  assertions: Assertion[];
}

// ── SDK Error ────────────────────────────────────────────────────────

export class VerifiedStateError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body: unknown
  ) {
    super(message);
    this.name = 'VerifiedStateError';
  }
}

// ── Client ───────────────────────────────────────────────────────────

export class VerifiedStateClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;

  private _cache: Map<string, Assertion> = new Map();
  private _lastSeq: number = 0;
  private _filterData: FilterResponse | null = null;
  private _filterBits: Uint8Array | null = null;
  private _subscribed: boolean = false;

  readonly meter: {
    authorize: (params: MeterAuthorizeParams) => Promise<MeterCapability>;
    delegate: (capabilityId: string, params: MeterDelegateParams) => Promise<MeterCapability>;
    revoke: (capabilityId: string) => Promise<MeterRevokeResult>;
    spend: (params: MeterSpendParams) => Promise<MeterSpendResult>;
    budget: (capabilityId: string) => Promise<MeterBudgetResult>;
    verify: (receiptId: string) => Promise<MeterVerifyResult>;
    settle: (params: MeterSettleParams) => Promise<MeterSettleResult>;
    receipts: (params: MeterReceiptsParams) => Promise<MeterReceiptsResult>;
  };

  constructor(options: ClientOptions) {
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl ?? 'https://api.verifiedstate.ai').replace(/\/$/, '');

    this.meter = {
      authorize: (params) => this.post<MeterCapability>('/meter/capabilities', {
        namespace_id: params.namespace_id,
        authorized_agent_id: params.authorizedAgentId,
        max_budget_cents: params.maxBudgetCents,
        currency: params.currency,
        scope: params.scope ? {
          allowed_providers: params.scope.allowedProviders,
          allowed_endpoint_classes: params.scope.allowedEndpointClasses,
        } : undefined,
        expires_at: params.expiresAt,
        parent_capability_id: params.parentCapabilityId,
        metadata: params.metadata,
      }),
      delegate: (capabilityId, params) => this.post<MeterCapability>(`/meter/capabilities/${capabilityId}/delegate`, {
        authorized_agent_id: params.authorizedAgentId,
        max_budget_cents: params.maxBudgetCents,
        currency: params.currency,
        scope: params.scope ? {
          allowed_providers: params.scope.allowedProviders,
          allowed_endpoint_classes: params.scope.allowedEndpointClasses,
        } : undefined,
        expires_at: params.expiresAt,
        metadata: params.metadata,
      }),
      revoke: (capabilityId) => this.post<MeterRevokeResult>(`/meter/capabilities/${capabilityId}/revoke`, {}),
      spend: (params) => this.post<MeterSpendResult>('/meter/spend', {
        namespace_id: params.namespace_id,
        capability_id: params.capabilityId,
        task_id: params.taskId,
        actor_id: params.actorId,
        provider_id: params.providerId,
        endpoint_class: params.endpointClass,
        usage_unit: params.usageUnit,
        usage_quantity: params.usageQuantity,
        cost_cents: params.costCents,
        occurred_at: params.occurredAt,
        pricing_version: params.pricingVersion,
        metadata: params.metadata,
      }),
      budget: (capabilityId) => this.get<MeterBudgetResult>(`/meter/budget/${encodeURIComponent(capabilityId)}`),
      verify: (receiptId) => this.get<MeterVerifyResult>(`/meter/receipts/${encodeURIComponent(receiptId)}/verify`),
      settle: (params) => this.post<MeterSettleResult>('/meter/settle', {
        namespace_id: params.namespace_id,
        capability_id: params.capabilityId,
        task_id: params.taskId,
      }),
      receipts: (params) => {
        const qs = new URLSearchParams();
        qs.set('namespace_id', params.namespace_id);
        if (params.capabilityId) qs.set('capability_id', params.capabilityId);
        if (params.taskId) qs.set('task_id', params.taskId);
        if (params.actorId) qs.set('actor_id', params.actorId);
        if (params.providerId) qs.set('provider_id', params.providerId);
        if (params.status) qs.set('status', params.status);
        if (params.since) qs.set('since', params.since);
        if (params.until) qs.set('until', params.until);
        if (params.limit != null) qs.set('limit', String(params.limit));
        if (params.offset != null) qs.set('offset', String(params.offset));
        return this.get<MeterReceiptsResult>(`/meter/receipts?${qs}`);
      },
    };
  }

  /** Store raw content and create an artifact with spans. */
  async ingest(params: IngestParams): Promise<IngestResult> {
    return this.post<IngestResult>('/ingest', params);
  }

  /** Extract structured assertions from an artifact using LLM. */
  async extract(params: ExtractParams): Promise<ExtractResult> {
    return this.post<ExtractResult>('/extract', params);
  }

  /** Run the verification ladder on an assertion and produce a signed receipt. */
  async verify(params: VerifyParams): Promise<VerifyResult> {
    return this.post<VerifyResult>('/verify', params);
  }

  /** Multi-channel retrieval with intent-aware routing and RRF ranking. */
  async query(params: QueryParams): Promise<QueryResult> {
    return this.post<QueryResult>('/query', params);
  }

  /** Retrieve a verification receipt by ID. */
  async receipt(receiptId: string): Promise<ReceiptDetail> {
    return this.get<ReceiptDetail>(`/receipt/${receiptId}`);
  }

  /** Get the Merkle chain for a writer principal. */
  async chain(writerPrincipal: string): Promise<ChainResult> {
    return this.get<ChainResult>(`/chain/${encodeURIComponent(writerPrincipal)}`);
  }

  /** Compress an artifact to IR1 format. */
  async compress(params: CompressParams): Promise<CompressResult> {
    return this.post<CompressResult>('/compress', params);
  }

  /** Decompress an encoded artifact back to source. */
  async decompress(params: DecompressParams): Promise<DecompressResult> {
    return this.post<DecompressResult>('/decompress', params);
  }

  /** Challenge an assertion with counter-evidence. */
  async challenge(params: ChallengeParams): Promise<ChallengeResult> {
    return this.post<ChallengeResult>('/challenge', params);
  }

  /** Retract an assertion. */
  async retract(params: RetractParams): Promise<RetractResult> {
    return this.post<RetractResult>('/retract', params);
  }

  /** Get memory health metrics for a namespace. */
  async health(namespaceId: string): Promise<HealthResult> {
    return this.get<HealthResult>(`/health/${namespaceId}`);
  }

  // ── Delta Subscription ──────────────────────────────────────────

  /** Subscribe to a namespace: download bloom filter and load current state into local cache. */
  async subscribe(namespaceId: string): Promise<void> {
    // 1. Download existence filter
    const filterResp = await this.get<FilterResponse>(`/filter/${namespaceId}`);
    this._filterData = filterResp;
    // Decode the base64 bloom filter
    const binary = atob(filterResp.filter);
    this._filterBits = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) this._filterBits[i] = binary.charCodeAt(i);

    // 2. Load current state into local cache
    const state = await this.get<CurrentStateResponse>(`/current-state/${namespaceId}`);
    this._cache.clear();
    for (const a of state.assertions) {
      this._cache.set(a.slot_key, a);
    }
    this._lastSeq = state.seq;
    this._subscribed = true;
  }

  /** Clear local subscription state. */
  async unsubscribe(): Promise<void> {
    this._cache.clear();
    this._filterData = null;
    this._filterBits = null;
    this._lastSeq = 0;
    this._subscribed = false;
  }

  /** Re-download the bloom filter for a namespace. */
  async refreshFilter(namespaceId: string): Promise<void> {
    const filterResp = await this.get<FilterResponse>(`/filter/${namespaceId}`);
    this._filterData = filterResp;
    const binary = atob(filterResp.filter);
    this._filterBits = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) this._filterBits[i] = binary.charCodeAt(i);
  }

  /** Sync local cache with missed deltas since last known sequence. */
  async resync(namespaceId: string): Promise<void> {
    const resp = await this.get<SyncResponse>(`/sync/${namespaceId}?since_seq=${this._lastSeq}`);
    if (resp.too_far_behind) {
      const state = await this.get<CurrentStateResponse>(`/current-state/${namespaceId}`);
      this._cache.clear();
      for (const a of state.assertions) this._cache.set(a.slot_key, a);
      this._lastSeq = state.seq;
      return;
    }
    for (const d of resp.deltas) {
      if (d.slot_key) this._cache.set(d.slot_key as string, d as unknown as Assertion);
    }
    this._lastSeq = resp.current_seq;
  }

  /** Four-tier fast query: filter -> cache -> current_state -> full query */
  async quickQuery(namespaceId: string, slotKey: string, minConfidence?: number): Promise<Assertion | null> {
    // Tier 0: bloom filter existence check
    if (this._subscribed) {
      const maybeExists = await this._bloomHas(slotKey);
      if (!maybeExists) return null; // definite negative
    }

    // Tier 1: local cache
    const cached = this._cache.get(slotKey);
    if (cached) {
      if (minConfidence && cached.confidence < minConfidence) return null;
      return cached;
    }

    // Tier 2: if subscribed, query current_state directly
    if (this._subscribed) {
      try {
        const result = await this.post<QueryResult>('/query', {
          namespace_id: namespaceId,
          query: { slotKey },
          mode: 'current',
          limit: 1,
        });
        if (result.assertions?.length) {
          const a = result.assertions[0]!;
          this._cache.set(a.slot_key, a);
          if (minConfidence && a.confidence < minConfidence) return null;
          return a;
        }
      } catch { /* fall through to tier 3 */ }
    }

    // Tier 3: full query
    const result = await this.post<QueryResult>('/query', {
      namespace_id: namespaceId,
      query_text: slotKey,
      limit: 1,
    });
    if (result.assertions?.length) {
      const a = result.assertions[0]!;
      this._cache.set(a.slot_key, a);
      if (minConfidence && a.confidence < minConfidence) return null;
      return a;
    }
    return null;
  }

  // ── Internal ─────────────────────────────────────────────────────

  private async _bloomHas(slotKey: string): Promise<boolean> {
    if (!this._filterBits || !this._filterData) return true;
    // Use Web Crypto if available, else always return true (skip filter)
    if (typeof crypto === 'undefined' || !crypto.subtle) return true;
    try {
      const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(slotKey));
      const hashView = new DataView(hashBuf);
      const bits = this._filterData.filter_bits;
      const numHashes = this._filterData.num_hashes;
      for (let i = 0; i < numHashes; i++) {
        const h = hashView.getUint32((i * 4) % 28, true) % bits;
        if (!(this._filterBits[Math.floor(h / 8)]! & (1 << (h % 8)))) return false;
      }
      return true;
    } catch {
      return true; // graceful fallback
    }
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    return this.handleResponse<T>(res);
  }

  private async get<T>(path: string): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
      },
    });
    return this.handleResponse<T>(res);
  }

  private async handleResponse<T>(res: Response): Promise<T> {
    const body = await res.json();
    if (!res.ok) {
      const msg = (body as { error?: string }).error ?? `HTTP ${res.status}`;
      throw new VerifiedStateError(msg, res.status, body);
    }
    return body as T;
  }
}

export default VerifiedStateClient;
