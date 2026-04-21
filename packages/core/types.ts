/** Row shapes aligned with Supabase column names (snake_case). */

export interface Namespace {
  id: string;
  owner_id: string;
  name: string;
  created_at: string;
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
  replaces_id: string | null;
  writer_principal: string;
  slot_exclusive: boolean;
  /** pgvector serialized as string in JSON responses */
  embedding: string | null;
  assertion_hash: string;
  prev_hash: string | null;
}

export interface Artifact {
  id: string;
  namespace_id: string;
  content_hash: string;
  source_type: string;
  source_id: string | null;
  r2_key: string | null;
  content: string | null;
  created_at: string;
}

export interface Span {
  id: string;
  artifact_id: string;
  start_offset: number;
  end_offset: number;
  normalized_text: string;
  span_hash: string;
}

export interface AssertionEvidence {
  assertion_id: string;
  span_id: string;
  support_type: string;
}

export interface Receipt {
  id: string;
  assertion_id: string | null;
  claim_hash: string;
  verification_class: string;
  status: string;
  confidence: number;
  support_score: number | null;
  source_trust_score: number | null;
  corroboration_factor: number | null;
  method_stack: string[];
  evidence_refs: string[] | null;
  counterevidence_count: number;
  discrepancy: Record<string, unknown> | null;
  verifier_id: string;
  policy_id: string | null;
  precedence_rank: number | null;
  supersedes_receipt_id: string | null;
  is_active: boolean;
  verified_at: string;
  valid_until: string | null;
  signature: string | null;
}

export interface ConflictSet {
  id: string;
  namespace_id: string;
  slot_key: string;
  assertion_ids: string[];
  resolution_status: string;
  resolved_winner_id: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
}

export interface Grant {
  id: string;
  namespace_id: string;
  principal_id: string;
  principal_role: string | null;
  verbs: string[];
  allowed_predicates: string[] | null;
  expires_at: string | null;
  created_at: string;
}

export interface SourceTrust {
  id: string;
  source_type: string;
  trust_score: number;
  updated_at: string;
}

export interface ChainHead {
  writer_principal: string;
  current_hash: string;
  assertion_count: number;
  updated_at: string;
}

export interface Policy {
  id: string;
  namespace_id: string | null;
  scope: string;
  precedence: number;
  version: number;
  rules: unknown;
  created_at: string;
  created_by: string;
}

export interface AuditLog {
  id: string;
  namespace_id: string;
  action: string;
  principal_id: string;
  assertion_id: string | null;
  receipt_id: string | null;
  policy_id: string | null;
  result: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface CompressionDictRow {
  id: number;
  namespace_id: string | null;
  term: string;
  token_id: number;
  frequency: number;
  last_used_at: string;
}

export interface EncodedArtifact {
  id: string;
  artifact_id: string;
  ir_content: string;
  literal_r2_key: string;
  source_hash: string;
  ir_token_count: number | null;
  original_token_count: number | null;
  compression_ratio: number | null;
  created_at: string;
}

export interface AssertionAction {
  id: string;
  action_type: string;
  agent_id: string;
  assertion_ids: string[];
  action_result: Record<string, unknown> | null;
  created_at: string;
}

export interface AssertionEdge {
  id: string;
  namespace_id: string;
  from_assertion_id: string;
  to_assertion_id: string;
  edge_type: string;
  weight: number;
  valid_range: string | null;
  created_at: string;
}

// ── Retrieval engine types ──────────────────────────────────────────

export interface ChannelPlan {
  exact: boolean;
  sparse: boolean;
  dense: boolean;
  temporal: boolean;
  graph: boolean;
  conflict: boolean;
  maxGraphDepth: number;
  temporalMode: 'current' | 'point_in_time' | 'range';
  conflictMode: 'winner_only' | 'all_with_evidence' | 'strict_abstention';
}

export interface ChannelScores {
  exact?: number;
  exactRank?: number;
  sparse?: number;
  sparseRank?: number;
  dense?: number;
  denseRank?: number;
  temporal?: number;
  temporalRank?: number;
  graph?: number;
  graphRank?: number;
}

export interface Candidate extends Assertion {
  channelScores: ChannelScores;
  in_conflict_set?: boolean;
  is_conflict_winner?: boolean;
}

export interface RankedResult extends Candidate {
  finalScore: number;
}

export interface AbstentionCheck {
  answerable: boolean;
  reason?: string;
  conflict_set?: string[];
}

export interface StructuredQuery {
  subject?: string;
  predicate?: string;
  timeRange?: { from?: string; to?: string };
  slotKey?: string;
}

export interface ParsedQuery {
  text: string;
  embedding: number[] | null;
  structured: StructuredQuery | null;
  timeRange: { from?: string; to?: string } | null;
  anchorIds: string[];
  slotKey: string | null;
}

export interface VerificationResult {
  final_confidence: number;
  support_score: number;
  source_trust_score: number;
  corroboration_factor: number;
  status: string;
}

export interface IngestRequest {
  namespace_id: string;
  content: string;
  source_type: string;
  source_id?: string;
}

export interface IngestResponse {
  artifact_id: string;
  span_count: number;
  r2_stored: boolean;
  assertions_created?: number;
  assertion_ids?: string[];
}

export interface ExtractRequest {
  namespace_id: string;
  artifact_id: string;
}

export interface ExtractResponse {
  assertions_created: number;
  assertion_ids: string[];
}

export interface VerifyRequest {
  assertion_id: string;
  namespace_id: string;
}

export interface VerifyResponse {
  receipt_id: string;
  status: string;
  final_confidence: number;
  conflicts_found: boolean;
}

export interface ChainResponse {
  writer_principal: string;
  current_hash: string;
  assertion_count: number;
  recent_assertions: Assertion[];
}

export interface QueryRequest {
  namespace_id: string;
  query_text?: string;
  query?: StructuredQuery;
  limit?: number;
  mode?: 'current' | 'point_in_time' | 'trusted';
  filters?: {
    status?: string;
    claim_class?: string;
    valid_only?: boolean;
  };
}

export interface QueryResponse {
  assertions: (Assertion & { finalScore?: number; context_relevance?: number })[];
  receipts: Record<string, Receipt>;
  /** Raw source content that produced the assertions (2.5.4 enrichment). */
  supporting_artifacts?: Array<{
    id: string;
    source_type?: string;
    source_id?: string;
    content?: string | null;
  }>;
  total: number;
  answerable: boolean;
  abstention_reason?: string;
  has_conflict?: boolean;
  conflict_set_id?: string;
  channels_used: string[];
  context?: { active: boolean; recent_assertions_used?: number; weight?: number; reason?: string };
}

export interface ReceiptDetailResponse {
  receipt: Receipt;
  assertion: Assertion | null;
  evidence_spans: Span[];
}
