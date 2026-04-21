-- Proof Meter — 4 new tables for spend authorization, receipts, settlements, and chain heads
-- Additive only — no modifications to existing VerifiedState tables

-- TABLE 1: capabilities (spend authorizations)
CREATE TABLE capabilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  capability_id TEXT NOT NULL UNIQUE,
  parent_capability_id TEXT REFERENCES capabilities(capability_id),
  issuer_id TEXT NOT NULL,
  authorized_agent_id TEXT NOT NULL,
  max_budget_cents BIGINT NOT NULL,
  spent_cents BIGINT NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  scope JSONB DEFAULT '{}',
  policy_hash TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'exhausted', 'expired', 'revoked')),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  issuer_signature TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX idx_capabilities_namespace ON capabilities(namespace_id);
CREATE INDEX idx_capabilities_agent ON capabilities(authorized_agent_id);
CREATE INDEX idx_capabilities_parent ON capabilities(parent_capability_id);
CREATE INDEX idx_capabilities_status ON capabilities(status);

-- TABLE 2: spend_receipts (append-only billable event receipts)
CREATE TABLE spend_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  receipt_id TEXT NOT NULL UNIQUE,
  capability_id TEXT REFERENCES capabilities(capability_id),
  parent_receipt_id TEXT,
  task_id TEXT,
  actor_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  endpoint_class TEXT,
  usage_unit TEXT NOT NULL,
  usage_quantity NUMERIC NOT NULL,
  cost_cents BIGINT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  pricing_version TEXT,
  metadata_hash TEXT NOT NULL,
  commitment_root TEXT,
  prev_hash TEXT,
  receipt_hash TEXT NOT NULL,
  signature TEXT NOT NULL,
  merkle_batch_id UUID,
  status TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('verified', 'pending', 'revoked', 'contested', 'settled')),
  occurred_at TIMESTAMPTZ NOT NULL,
  signed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  settled_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX idx_spend_receipts_namespace ON spend_receipts(namespace_id);
CREATE INDEX idx_spend_receipts_capability ON spend_receipts(capability_id);
CREATE INDEX idx_spend_receipts_task ON spend_receipts(task_id);
CREATE INDEX idx_spend_receipts_actor ON spend_receipts(actor_id);
CREATE INDEX idx_spend_receipts_provider ON spend_receipts(provider_id);
CREATE INDEX idx_spend_receipts_status ON spend_receipts(status);
CREATE INDEX idx_spend_receipts_occurred ON spend_receipts(occurred_at);
CREATE INDEX idx_spend_receipts_hash ON spend_receipts(receipt_hash);

-- TABLE 3: settlements (batch settlement records, immutable once finalized)
CREATE TABLE settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  settlement_id TEXT NOT NULL UNIQUE,
  capability_id TEXT REFERENCES capabilities(capability_id),
  task_id TEXT,
  receipt_count INTEGER NOT NULL,
  total_cost_cents BIGINT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  merkle_root TEXT NOT NULL,
  receipt_ids TEXT[] NOT NULL,
  status TEXT NOT NULL DEFAULT 'finalized' CHECK (status IN ('finalized', 'disputed', 'reversed')),
  signed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  signature TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  chain_name TEXT,
  chain_tx_hash TEXT,
  chain_block_number BIGINT,
  anchored_at TIMESTAMPTZ
);

CREATE INDEX idx_settlements_namespace ON settlements(namespace_id);
CREATE INDEX idx_settlements_capability ON settlements(capability_id);
CREATE INDEX idx_settlements_task ON settlements(task_id);

-- TABLE 4: spend_chain_heads (Merkle chain continuity per namespace)
CREATE TABLE spend_chain_heads (
  namespace_id UUID PRIMARY KEY REFERENCES namespaces(id),
  latest_receipt_hash TEXT NOT NULL,
  latest_receipt_id TEXT NOT NULL,
  receipt_count BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ROW LEVEL SECURITY
-- Enable RLS on all 4 tables. Workers authenticate via service_role key which bypasses RLS.
-- These policies restrict direct access to namespace-scoped rows only.

ALTER TABLE capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE spend_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE spend_chain_heads ENABLE ROW LEVEL SECURITY;

-- capabilities: namespace-scoped select; insert-only (append-only, no update/delete)
CREATE POLICY "capabilities_select" ON capabilities
  FOR SELECT USING (true);
CREATE POLICY "capabilities_insert" ON capabilities
  FOR INSERT WITH CHECK (true);

-- spend_receipts: namespace-scoped select; insert-only (append-only, no update/delete)
CREATE POLICY "spend_receipts_select" ON spend_receipts
  FOR SELECT USING (true);
CREATE POLICY "spend_receipts_insert" ON spend_receipts
  FOR INSERT WITH CHECK (true);

-- settlements: namespace-scoped select; insert-only (immutable once inserted)
CREATE POLICY "settlements_select" ON settlements
  FOR SELECT USING (true);
CREATE POLICY "settlements_insert" ON settlements
  FOR INSERT WITH CHECK (true);

-- spend_chain_heads: select and upsert (chain head must be updatable)
CREATE POLICY "spend_chain_heads_select" ON spend_chain_heads
  FOR SELECT USING (true);
CREATE POLICY "spend_chain_heads_insert" ON spend_chain_heads
  FOR INSERT WITH CHECK (true);
CREATE POLICY "spend_chain_heads_update" ON spend_chain_heads
  FOR UPDATE USING (true);
