-- Migration 005: Multi-channel retrieval engine
-- Adds assertion_edges table, bitemporal columns, full-text search, and auto-edge trigger

-- ═══════════════════════════════════════════════════════════════════
-- 1. assertion_edges table (graph traversal)
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE assertion_edges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL,
  from_assertion_id UUID REFERENCES assertions(id),
  to_assertion_id UUID REFERENCES assertions(id),
  edge_type TEXT NOT NULL,  -- supports, supersedes, caused_by, mentions_entity, same_subject, reviewed_by, decided_by, derived_from_receipt
  weight FLOAT DEFAULT 1.0,
  valid_range tstzrange,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_edges_from ON assertion_edges (namespace_id, from_assertion_id, edge_type);
CREATE INDEX idx_edges_to ON assertion_edges (namespace_id, to_assertion_id, edge_type);

-- ═══════════════════════════════════════════════════════════════════
-- 2. New columns on assertions (bitemporal + full-text search)
-- ═══════════════════════════════════════════════════════════════════

-- Bitemporal: when it was true in the world vs when the system learned it
ALTER TABLE assertions ADD COLUMN system_time_start TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE assertions ADD COLUMN system_time_end TIMESTAMPTZ;

-- Generated range columns for GiST indexing
ALTER TABLE assertions ADD COLUMN valid_range tstzrange
  GENERATED ALWAYS AS (tstzrange(valid_from, valid_to)) STORED;
ALTER TABLE assertions ADD COLUMN system_range tstzrange
  GENERATED ALWAYS AS (tstzrange(system_time_start, system_time_end)) STORED;

-- Full-text search vector for sparse/lexical retrieval
ALTER TABLE assertions ADD COLUMN search_tsv tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', COALESCE(subject::text, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(predicate, '')), 'B') ||
    setweight(to_tsvector('english', COALESCE(object::text, '')), 'C')
  ) STORED;

-- ═══════════════════════════════════════════════════════════════════
-- 3. New indexes
-- ═══════════════════════════════════════════════════════════════════

-- Sparse lexical (GIN on tsvector)
CREATE INDEX idx_assertions_fts ON assertions USING GIN (search_tsv);

-- Temporal validity (GiST on range)
CREATE INDEX idx_temporal_valid ON assertions USING GIST (valid_range);
CREATE INDEX idx_temporal_system ON assertions USING GIST (system_range);

-- Filtered slot lookup (only active, non-retracted)
DROP INDEX IF EXISTS idx_assertions_namespace_slot;
CREATE INDEX idx_assertions_slot_active ON assertions (namespace_id, slot_key, confidence DESC)
  WHERE status NOT IN ('retracted', 'falsified');

-- ═══════════════════════════════════════════════════════════════════
-- 4. Trigger: auto-create edges on assertion insert
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION create_assertion_edges()
RETURNS TRIGGER AS $$
BEGIN
  -- Supersession edge
  IF NEW.replaces_id IS NOT NULL THEN
    INSERT INTO assertion_edges (namespace_id, from_assertion_id, to_assertion_id, edge_type, weight)
    VALUES (NEW.namespace_id, NEW.id, NEW.replaces_id, 'supersedes', 1.0);
  END IF;

  -- Same-subject edges (link to recent assertions with same subject)
  INSERT INTO assertion_edges (namespace_id, from_assertion_id, to_assertion_id, edge_type, weight)
  SELECT NEW.namespace_id, NEW.id, a.id, 'same_subject', 0.8
  FROM assertions a
  WHERE a.namespace_id = NEW.namespace_id
    AND a.subject = NEW.subject
    AND a.id != NEW.id
    AND a.status NOT IN ('retracted', 'falsified')
  ORDER BY a.recorded_at DESC
  LIMIT 10;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_create_edges
AFTER INSERT ON assertions
FOR EACH ROW EXECUTE FUNCTION create_assertion_edges();

-- ═══════════════════════════════════════════════════════════════════
-- 5. RPC: Sparse full-text search
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION search_assertions_sparse(
  p_namespace_id UUID,
  p_query TEXT,
  p_match_limit INT DEFAULT 50
)
RETURNS TABLE (
  id UUID,
  namespace_id UUID,
  slot_key TEXT,
  subject JSONB,
  predicate TEXT,
  object JSONB,
  claim_class TEXT,
  confidence FLOAT,
  status TEXT,
  valid_from TIMESTAMPTZ,
  valid_to TIMESTAMPTZ,
  recorded_at TIMESTAMPTZ,
  replaces_id UUID,
  writer_principal TEXT,
  slot_exclusive BOOLEAN,
  embedding vector(1024),
  assertion_hash TEXT,
  prev_hash TEXT,
  system_time_start TIMESTAMPTZ,
  system_time_end TIMESTAMPTZ,
  rank REAL
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    a.id, a.namespace_id, a.slot_key, a.subject, a.predicate, a.object,
    a.claim_class, a.confidence, a.status, a.valid_from, a.valid_to,
    a.recorded_at, a.replaces_id, a.writer_principal, a.slot_exclusive,
    a.embedding, a.assertion_hash, a.prev_hash,
    a.system_time_start, a.system_time_end,
    ts_rank_cd(a.search_tsv, to_tsquery('english', p_query)) AS rank
  FROM assertions a
  WHERE a.namespace_id = p_namespace_id
    AND a.search_tsv @@ to_tsquery('english', p_query)
    AND a.status NOT IN ('retracted', 'falsified')
  ORDER BY rank DESC
  LIMIT p_match_limit;
$$;

GRANT EXECUTE ON FUNCTION search_assertions_sparse(UUID, TEXT, INT)
  TO anon, authenticated, service_role;

-- ═══════════════════════════════════════════════════════════════════
-- 6. RPC: Recursive graph walk
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION graph_walk_assertions(
  p_seed_ids UUID[],
  p_namespace_id UUID,
  p_max_depth INT DEFAULT 3,
  p_limit INT DEFAULT 50
)
RETURNS TABLE (
  id UUID,
  namespace_id UUID,
  slot_key TEXT,
  subject JSONB,
  predicate TEXT,
  object JSONB,
  claim_class TEXT,
  confidence FLOAT,
  status TEXT,
  valid_from TIMESTAMPTZ,
  valid_to TIMESTAMPTZ,
  recorded_at TIMESTAMPTZ,
  replaces_id UUID,
  writer_principal TEXT,
  slot_exclusive BOOLEAN,
  embedding vector(1024),
  assertion_hash TEXT,
  prev_hash TEXT,
  system_time_start TIMESTAMPTZ,
  system_time_end TIMESTAMPTZ,
  path_weight FLOAT,
  depth INT
)
LANGUAGE sql
STABLE
AS $$
  WITH RECURSIVE graph_walk AS (
    -- Seed: starting assertions
    SELECT
      ae.to_assertion_id AS assertion_id,
      ae.edge_type,
      1 AS depth,
      ARRAY[ae.from_assertion_id] AS path,
      ae.weight AS path_weight
    FROM assertion_edges ae
    WHERE ae.from_assertion_id = ANY(p_seed_ids)
      AND ae.namespace_id = p_namespace_id
      AND (ae.valid_range IS NULL OR now() <@ ae.valid_range)

    UNION ALL

    -- Expand: follow edges up to max depth
    SELECT
      ae.to_assertion_id,
      ae.edge_type,
      gw.depth + 1,
      gw.path || ae.from_assertion_id,
      gw.path_weight * ae.weight * (CASE gw.depth + 1 WHEN 2 THEN 0.7 WHEN 3 THEN 0.4 ELSE 0.2 END)
    FROM assertion_edges ae
    JOIN graph_walk gw ON ae.from_assertion_id = gw.assertion_id
    WHERE gw.depth < p_max_depth
      AND NOT ae.to_assertion_id = ANY(gw.path)
      AND ae.namespace_id = p_namespace_id
      AND (ae.valid_range IS NULL OR now() <@ ae.valid_range)
  )
  SELECT DISTINCT ON (gw.assertion_id)
    a.id, a.namespace_id, a.slot_key, a.subject, a.predicate, a.object,
    a.claim_class, a.confidence, a.status, a.valid_from, a.valid_to,
    a.recorded_at, a.replaces_id, a.writer_principal, a.slot_exclusive,
    a.embedding, a.assertion_hash, a.prev_hash,
    a.system_time_start, a.system_time_end,
    gw.path_weight,
    gw.depth
  FROM graph_walk gw
  JOIN assertions a ON a.id = gw.assertion_id
  WHERE a.status NOT IN ('retracted', 'falsified')
  ORDER BY gw.assertion_id, gw.path_weight DESC
  LIMIT p_limit;
$$;

GRANT EXECUTE ON FUNCTION graph_walk_assertions(UUID[], UUID, INT, INT)
  TO anon, authenticated, service_role;
