-- Verified Memory — initial schema (Phase 1)
-- Requires: Supabase Postgres + pgvector

CREATE EXTENSION IF NOT EXISTS vector;

-- Ownership boundaries
CREATE TABLE namespaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- The atomic unit: an assertion (subject-predicate-object claim)
CREATE TABLE assertions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  slot_key TEXT NOT NULL,
  subject JSONB NOT NULL,
  predicate TEXT NOT NULL,
  object JSONB NOT NULL,
  claim_class TEXT NOT NULL,
  confidence FLOAT DEFAULT 0.5,
  status TEXT DEFAULT 'proposed',
  valid_from TIMESTAMPTZ DEFAULT NOW(),
  valid_to TIMESTAMPTZ,
  recorded_at TIMESTAMPTZ DEFAULT NOW(),
  replaces_id UUID REFERENCES assertions(id),
  writer_principal TEXT NOT NULL,
  slot_exclusive BOOLEAN DEFAULT FALSE,
  embedding VECTOR(1024),
  assertion_hash TEXT NOT NULL,
  prev_hash TEXT,
  UNIQUE(namespace_id, slot_key, valid_from)
);

-- Raw evidence backing assertions
CREATE TABLE artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL,
  content_hash TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT,
  r2_key TEXT,
  content TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Addressable slices of artifacts (evidence spans)
CREATE TABLE spans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artifact_id UUID REFERENCES artifacts(id) NOT NULL,
  start_offset INT NOT NULL,
  end_offset INT NOT NULL,
  normalized_text TEXT NOT NULL,
  span_hash TEXT NOT NULL
);

-- Links assertions to their evidence
CREATE TABLE assertion_evidence (
  assertion_id UUID REFERENCES assertions(id) NOT NULL,
  span_id UUID REFERENCES spans(id) NOT NULL,
  support_type TEXT DEFAULT 'direct',
  PRIMARY KEY (assertion_id, span_id)
);

-- Verification receipts (THE PRODUCT)
CREATE TABLE receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assertion_id UUID REFERENCES assertions(id),
  claim_hash TEXT NOT NULL,
  verification_class TEXT NOT NULL,
  status TEXT NOT NULL,
  confidence FLOAT NOT NULL,
  support_score FLOAT,
  source_trust_score FLOAT,
  corroboration_factor FLOAT DEFAULT 1.0,
  method_stack TEXT[] NOT NULL,
  evidence_refs UUID[],
  counterevidence_count INT DEFAULT 0,
  discrepancy JSONB,
  verifier_id TEXT NOT NULL,
  policy_id TEXT,
  precedence_rank INT,
  supersedes_receipt_id UUID REFERENCES receipts(id),
  is_active BOOLEAN DEFAULT TRUE,
  verified_at TIMESTAMPTZ DEFAULT NOW(),
  valid_until TIMESTAMPTZ,
  signature TEXT
);

-- Conflict tracking (first-class objects)
CREATE TABLE conflict_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL,
  slot_key TEXT NOT NULL,
  assertion_ids UUID[] NOT NULL,
  resolution_status TEXT DEFAULT 'open',
  resolved_winner_id UUID REFERENCES assertions(id),
  resolved_at TIMESTAMPTZ,
  resolved_by TEXT
);

-- Permission grants (per-agent, per-verb, per-predicate)
CREATE TABLE grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID REFERENCES namespaces(id) NOT NULL,
  principal_id TEXT NOT NULL,
  principal_role TEXT,
  verbs TEXT[] NOT NULL,
  allowed_predicates TEXT[],
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Source trust scores
CREATE TABLE source_trust (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type TEXT NOT NULL,
  trust_score FLOAT NOT NULL DEFAULT 0.5,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Merkle chain heads (tamper-evident provenance per writer)
CREATE TABLE chain_heads (
  writer_principal TEXT PRIMARY KEY,
  current_hash TEXT NOT NULL,
  assertion_count INT DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Governance policies
CREATE TABLE policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID REFERENCES namespaces(id),
  scope TEXT NOT NULL,
  precedence INT NOT NULL,
  version INT DEFAULT 1,
  rules JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  created_by TEXT NOT NULL
);

-- Immutable audit log
CREATE TABLE audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL,
  action TEXT NOT NULL,
  principal_id TEXT NOT NULL,
  assertion_id UUID,
  receipt_id UUID,
  policy_id UUID,
  result TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Compression dictionary
CREATE TABLE compression_dict (
  id SERIAL PRIMARY KEY,
  namespace_id UUID REFERENCES namespaces(id),
  term TEXT NOT NULL,
  token_id INT NOT NULL,
  frequency INT DEFAULT 1,
  last_used_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(namespace_id, term)
);

-- Encoded artifacts (IR + literal sidecar references)
CREATE TABLE encoded_artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artifact_id UUID REFERENCES artifacts(id) NOT NULL,
  ir_content TEXT NOT NULL,
  literal_r2_key TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  ir_token_count INT,
  original_token_count INT,
  compression_ratio FLOAT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Causal lineage (which assertions informed which agent actions)
CREATE TABLE assertion_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action_type TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  assertion_ids UUID[] NOT NULL,
  action_result JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Bayesian confidence propagation trigger
CREATE OR REPLACE FUNCTION update_related_confidence()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.replaces_id IS NOT NULL THEN
    UPDATE assertions
    SET confidence = confidence * 0.5,
        status = CASE WHEN status = 'verified' THEN 'superseded' ELSE status END
    WHERE id = NEW.replaces_id;
  END IF;

  UPDATE assertions
  SET confidence = CASE
    WHEN object = NEW.object THEN LEAST(confidence * 1.15, 1.0)
    WHEN slot_exclusive = TRUE AND object != NEW.object THEN confidence * 0.85
    ELSE confidence
  END
  WHERE namespace_id = NEW.namespace_id
    AND slot_key = NEW.slot_key
    AND id != NEW.id
    AND status NOT IN ('retracted', 'falsified', 'expired');

  INSERT INTO chain_heads (writer_principal, current_hash, assertion_count)
  VALUES (NEW.writer_principal, NEW.assertion_hash, 1)
  ON CONFLICT (writer_principal) DO UPDATE
  SET current_hash = NEW.assertion_hash,
      assertion_count = chain_heads.assertion_count + 1,
      updated_at = NOW();

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_related_confidence
AFTER INSERT ON assertions
FOR EACH ROW EXECUTE FUNCTION update_related_confidence();

-- Indexes (per build context)
CREATE INDEX idx_assertions_namespace_slot ON assertions(namespace_id, slot_key);
CREATE INDEX idx_assertions_status ON assertions(status);
CREATE INDEX idx_assertions_valid ON assertions(valid_from, valid_to);
CREATE INDEX idx_receipts_assertion ON receipts(assertion_id);
CREATE INDEX idx_receipts_active ON receipts(is_active) WHERE is_active = TRUE;
CREATE INDEX idx_conflict_sets_namespace ON conflict_sets(namespace_id);
CREATE INDEX idx_audit_namespace ON audit_log(namespace_id, created_at);
CREATE INDEX idx_assertion_actions_assertions ON assertion_actions USING GIN(assertion_ids);

-- RPC: PostgREST cannot express pgvector distance filters; used by POST /query
CREATE OR REPLACE FUNCTION search_assertions_semantic(
  p_namespace_id UUID,
  p_query_embedding vector(1024),
  p_match_limit INT DEFAULT 20,
  p_status TEXT DEFAULT NULL,
  p_claim_class TEXT DEFAULT NULL,
  p_valid_only BOOLEAN DEFAULT TRUE
)
RETURNS TABLE (
  assertion_id UUID,
  distance DOUBLE PRECISION
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    a.id AS assertion_id,
    (a.embedding <=> p_query_embedding) AS distance
  FROM assertions a
  WHERE a.namespace_id = p_namespace_id
    AND a.embedding IS NOT NULL
    AND (
      NOT p_valid_only
      OR a.valid_to IS NULL
      OR a.valid_to > NOW()
    )
    AND (p_status IS NULL OR a.status = p_status)
    AND (p_claim_class IS NULL OR a.claim_class = p_claim_class)
  ORDER BY a.embedding <=> p_query_embedding
  LIMIT p_match_limit;
$$;

CREATE OR REPLACE FUNCTION search_assertions_by_slot_key(
  p_namespace_id UUID,
  p_slot_key TEXT,
  p_match_limit INT DEFAULT 20,
  p_status TEXT DEFAULT NULL,
  p_claim_class TEXT DEFAULT NULL,
  p_valid_only BOOLEAN DEFAULT TRUE
)
RETURNS SETOF assertions
LANGUAGE sql
STABLE
AS $$
  SELECT a.*
  FROM assertions a
  WHERE a.namespace_id = p_namespace_id
    AND a.slot_key = p_slot_key
    AND (
      NOT p_valid_only
      OR a.valid_to IS NULL
      OR a.valid_to > NOW()
    )
    AND (p_status IS NULL OR a.status = p_status)
    AND (p_claim_class IS NULL OR a.claim_class = p_claim_class)
  ORDER BY a.recorded_at DESC
  LIMIT p_match_limit;
$$;

GRANT EXECUTE ON FUNCTION search_assertions_semantic(
  UUID, vector(1024), INT, TEXT, TEXT, BOOLEAN
) TO anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION search_assertions_by_slot_key(
  UUID, TEXT, INT, TEXT, TEXT, BOOLEAN
) TO anon, authenticated, service_role;
