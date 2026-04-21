-- Batch 3.3: Tables for steward fan-out

-- ═══════════════════════════════════════════════════════════════════
-- 1. Salience scores on assertions and chunks
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE assertions ADD COLUMN IF NOT EXISTS salience FLOAT DEFAULT 0.5;
ALTER TABLE chunks ADD COLUMN IF NOT EXISTS salience FLOAT DEFAULT 0.5;

CREATE INDEX IF NOT EXISTS idx_assertions_salience ON assertions(namespace_id, salience DESC)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_chunks_salience ON chunks(namespace_id, salience DESC)
  WHERE superseded_by_chunk_id IS NULL;

-- ═══════════════════════════════════════════════════════════════════
-- 2. Contradictions projection table
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE contradictions_to_review (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  proposal_id UUID NOT NULL REFERENCES proposals(id),
  assertion_a_id UUID NOT NULL REFERENCES assertions(id),
  assertion_b_id UUID NOT NULL REFERENCES assertions(id),
  conflict_type TEXT NOT NULL,
  confidence FLOAT NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_contradictions_ns ON contradictions_to_review(namespace_id, resolved, created_at DESC);

ALTER TABLE contradictions_to_review ENABLE ROW LEVEL SECURITY;
CREATE POLICY "contradictions_select_ns" ON contradictions_to_review
  FOR SELECT USING (namespace_id = ANY(user_namespace_ids()));
CREATE POLICY "contradictions_insert_ns" ON contradictions_to_review
  FOR INSERT WITH CHECK (namespace_id = ANY(user_namespace_ids()));

-- ═══════════════════════════════════════════════════════════════════
-- 3. Context chain for continuous conversation (summarizer)
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE context_chain (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL,
  entry_order INT NOT NULL,
  summary_text TEXT NOT NULL,
  summarized_message_ids UUID[],
  preservation_score FLOAT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by_steward_run_id UUID REFERENCES steward_runs(id),
  UNIQUE(conversation_id, entry_order)
);

CREATE INDEX idx_context_chain_conv ON context_chain(conversation_id, entry_order);

ALTER TABLE context_chain ENABLE ROW LEVEL SECURITY;
-- Context chain is readable by anyone who can access the conversation
CREATE POLICY "context_chain_select" ON context_chain FOR SELECT USING (true);
CREATE POLICY "context_chain_insert" ON context_chain FOR INSERT WITH CHECK (true);

-- ═══════════════════════════════════════════════════════════════════
-- 4. Add proposal_type values used by new stewards
-- ═══════════════════════════════════════════════════════════════════

-- Update proposals check constraint to include new types
ALTER TABLE proposals DROP CONSTRAINT IF EXISTS proposals_proposal_type_check;
ALTER TABLE proposals ADD CONSTRAINT proposals_proposal_type_check CHECK (
  proposal_type IN (
    'consolidate', 'supersede', 'retract', 'update_working_state',
    'add_derivation', 'confidence_decay', 'flag_contradiction',
    'cascade_exceeded_depth', 'strengthen', 'update_salience',
    'add_context_chain_entry'
  )
);
