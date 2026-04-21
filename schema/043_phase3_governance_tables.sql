-- Phase 3 Batch 3.1B: Governance ledger, proposals, working-state blocks, steward runs

-- ═══════════════════════════════════════════════════════════════════
-- 1. Governance policies — deterministic policy evaluation ledger
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE governance_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_type TEXT NOT NULL,
  target TEXT NOT NULL, -- steward_type or 'default'
  config JSONB NOT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  superseded_by UUID REFERENCES governance_policies(id)
);

CREATE INDEX idx_governance_policies_type ON governance_policies(policy_type, target)
  WHERE superseded_by IS NULL;

-- Seed initial policies from governance spec

-- Auto-approval thresholds per steward type
INSERT INTO governance_policies (policy_type, target, config) VALUES
  ('auto_approval_threshold', 'consolidation_steward', '{"threshold": 0.9}'),
  ('auto_approval_threshold', 'salience_scorer_steward', '{"threshold": 1.0}'),
  ('auto_approval_threshold', 'contradiction_detector_steward', '{"threshold": null, "note": "never auto-approves"}'),
  ('auto_approval_threshold', 'summarizer_steward', '{"threshold": 0.85}'),
  ('auto_approval_threshold', 'retraction_cascade_steward', '{"threshold": 0.95}'),
  ('auto_approval_threshold', 'default', '{"threshold": 0.95}');

-- Rate limits per steward per namespace per hour
INSERT INTO governance_policies (policy_type, target, config) VALUES
  ('max_proposals_per_hour', 'consolidation_steward', '{"limit": 100}'),
  ('max_proposals_per_hour', 'salience_scorer_steward', '{"limit": 500}'),
  ('max_proposals_per_hour', 'contradiction_detector_steward', '{"limit": 50}'),
  ('max_proposals_per_hour', 'summarizer_steward', '{"limit": 30}'),
  ('max_proposals_per_hour', 'default', '{"limit": 60}');

-- Auto-approval whitelist
INSERT INTO governance_policies (policy_type, target, config) VALUES
  ('auto_approval_whitelist', 'global', '{
    "allowed": [
      "consolidation_steward",
      "salience_scorer_steward",
      "summarizer_steward",
      "retraction_cascade_steward"
    ],
    "denied": ["contradiction_detector_steward"],
    "default_deny": true
  }');

-- Allowed steward versions
INSERT INTO governance_policies (policy_type, target, config) VALUES
  ('allowed_steward_versions', 'consolidation_steward', '{"versions": ["v1"]}'),
  ('allowed_steward_versions', 'salience_scorer_steward', '{"versions": ["v1"]}'),
  ('allowed_steward_versions', 'contradiction_detector_steward', '{"versions": ["v1"]}'),
  ('allowed_steward_versions', 'summarizer_steward', '{"versions": ["v1"]}'),
  ('allowed_steward_versions', 'retraction_cascade_steward', '{"versions": ["v1"]}');

-- Safety caps
INSERT INTO governance_policies (policy_type, target, config) VALUES
  ('retraction_cascade_depth_max', 'global', '{"max_depth": 10}'),
  ('loop_prevention_window_seconds', 'global', '{"seconds": 60}');

-- ═══════════════════════════════════════════════════════════════════
-- 2. Steward runs — every execution logged
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE steward_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  steward_type TEXT NOT NULL,
  steward_version TEXT NOT NULL DEFAULT 'v1',
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  source_event_id TEXT, -- what triggered this run
  status TEXT NOT NULL DEFAULT 'started'
    CHECK (status IN ('started', 'completed', 'failed', 'rate_limited', 'version_rejected', 'loop_detected')),
  input_events JSONB,
  output_proposal_ids UUID[],
  error TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  UNIQUE(steward_type, namespace_id, source_event_id, steward_version)
);

CREATE INDEX idx_steward_runs_namespace ON steward_runs(namespace_id, steward_type, started_at DESC);
CREATE INDEX idx_steward_runs_rate ON steward_runs(steward_type, namespace_id, started_at DESC)
  WHERE status NOT IN ('rate_limited', 'version_rejected');

-- ═══════════════════════════════════════════════════════════════════
-- 3. Proposals — proposed changes with governance decision
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  steward_type TEXT NOT NULL,
  steward_version TEXT NOT NULL DEFAULT 'v1',
  steward_run_id UUID REFERENCES steward_runs(id),
  proposal_type TEXT NOT NULL
    CHECK (proposal_type IN (
      'consolidate', 'supersede', 'retract', 'update_working_state',
      'add_derivation', 'confidence_decay', 'flag_contradiction',
      'cascade_exceeded_depth', 'strengthen'
    )),
  source_event_ids UUID[],
  target_entity_ids UUID[],
  payload JSONB NOT NULL,
  confidence FLOAT NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'auto_approved', 'manually_approved', 'rejected', 'reversed')),
  decided_at TIMESTAMPTZ,
  decided_by TEXT, -- 'governance:auto' or user_id
  reversal_receipt_id UUID REFERENCES receipts(id),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_proposals_namespace ON proposals(namespace_id, status, created_at DESC);
CREATE INDEX idx_proposals_pending ON proposals(namespace_id)
  WHERE status = 'pending';
CREATE INDEX idx_proposals_steward ON proposals(steward_type, created_at DESC);

-- ═══════════════════════════════════════════════════════════════════
-- 4. Proposal decisions — audit log
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE proposal_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id UUID NOT NULL REFERENCES proposals(id),
  decision TEXT NOT NULL CHECK (decision IN ('auto_approved', 'manually_approved', 'rejected', 'reversed')),
  decided_by TEXT NOT NULL, -- 'governance:auto', 'governance:policy:XYZ', or user_id
  reason TEXT,
  policy_id UUID REFERENCES governance_policies(id),
  receipt_id UUID REFERENCES receipts(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_proposal_decisions_proposal ON proposal_decisions(proposal_id);

-- ═══════════════════════════════════════════════════════════════════
-- 5. Working-state blocks — living state per scope
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE working_state_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  scope_type TEXT NOT NULL
    CHECK (scope_type IN ('conversation', 'space', 'entity', 'task', 'agent')),
  scope_id UUID NOT NULL,
  version INT NOT NULL DEFAULT 1,
  content JSONB NOT NULL, -- {summary, open_loops, current_focus, recent_decisions, active_constraints, relevant_entities, supporting_refs}
  confidence FLOAT NOT NULL DEFAULT 1.0,
  freshness_event_id UUID,
  derived_from_projection_version INT,
  supersedes_id UUID REFERENCES working_state_blocks(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_working_state_scope ON working_state_blocks(namespace_id, scope_type, scope_id, version DESC);
CREATE INDEX idx_working_state_current ON working_state_blocks(namespace_id, scope_type, scope_id)
  WHERE supersedes_id IS NULL; -- current active blocks

-- ═══════════════════════════════════════════════════════════════════
-- RLS on all new tables
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE governance_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE steward_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE proposal_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE working_state_blocks ENABLE ROW LEVEL SECURITY;

-- Governance policies: readable by all (transparent), writable by service role only
CREATE POLICY "governance_policies_select" ON governance_policies FOR SELECT USING (true);

-- Namespace-scoped tables
CREATE POLICY "steward_runs_select_ns" ON steward_runs
  FOR SELECT USING (namespace_id = ANY(user_namespace_ids()));
CREATE POLICY "steward_runs_insert_ns" ON steward_runs
  FOR INSERT WITH CHECK (namespace_id = ANY(user_namespace_ids()));

CREATE POLICY "proposals_select_ns" ON proposals
  FOR SELECT USING (namespace_id = ANY(user_namespace_ids()));
CREATE POLICY "proposals_insert_ns" ON proposals
  FOR INSERT WITH CHECK (namespace_id = ANY(user_namespace_ids()));
CREATE POLICY "proposals_update_ns" ON proposals
  FOR UPDATE USING (namespace_id = ANY(user_namespace_ids()));

CREATE POLICY "proposal_decisions_select" ON proposal_decisions FOR SELECT USING (true);
CREATE POLICY "proposal_decisions_insert" ON proposal_decisions FOR INSERT WITH CHECK (true);

CREATE POLICY "working_state_select_ns" ON working_state_blocks
  FOR SELECT USING (namespace_id = ANY(user_namespace_ids()));
CREATE POLICY "working_state_insert_ns" ON working_state_blocks
  FOR INSERT WITH CHECK (namespace_id = ANY(user_namespace_ids()));
CREATE POLICY "working_state_update_ns" ON working_state_blocks
  FOR UPDATE USING (namespace_id = ANY(user_namespace_ids()));
