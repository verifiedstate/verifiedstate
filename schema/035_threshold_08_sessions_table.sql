-- Batch 5.6: Raise overlap threshold to 0.8, add sessions table,
-- add source_session_id on assertions.

-- ═══════════════════════════════════════════════════════════════════
-- 1. Raise find_chunk_for_span threshold to 0.8
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION find_chunk_for_span(
  p_artifact_id UUID,
  p_span_start INT,
  p_span_end INT
)
RETURNS UUID AS $$
DECLARE
  result_id UUID;
  span_len INT;
BEGIN
  span_len := p_span_end - p_span_start;
  IF span_len <= 0 THEN RETURN NULL; END IF;

  SELECT c.id INTO result_id
  FROM chunks c
  JOIN passages p ON c.passage_id = p.id
  WHERE p.artifact_id = p_artifact_id
    AND GREATEST(p.char_start, p_span_start) < LEAST(p.char_end, p_span_end)
    AND (LEAST(p.char_end, p_span_end) - GREATEST(p.char_start, p_span_start))::float
        / span_len::float >= 0.8
  ORDER BY
    (LEAST(p.char_end, p_span_end) - GREATEST(p.char_start, p_span_start))::float
    / span_len::float DESC,
    p.char_start ASC
  LIMIT 1;

  RETURN result_id;
END;
$$ LANGUAGE plpgsql STABLE;

-- Analyze: how many assertions currently linked at 0.5 would survive 0.8?
-- And how many would lose their link?
-- This is a diagnostic CTE — the actual re-link follows.

-- First: clear all source_chunk_id and re-run at 0.8
-- (preserves only matches that meet the stricter threshold)
UPDATE assertions SET source_chunk_id = NULL WHERE source_chunk_id IS NOT NULL;

-- Re-link at 0.8 threshold
WITH candidate_overlaps AS (
  SELECT
    a.id AS assertion_id,
    c.id AS chunk_id,
    GREATEST(0, LEAST(p.char_end, s.end_offset) -
             GREATEST(p.char_start, s.start_offset))::float /
             NULLIF((s.end_offset - s.start_offset), 0)::float
             AS overlap_ratio
  FROM assertions a
  JOIN assertion_evidence ae ON ae.assertion_id = a.id
  JOIN spans s ON s.id = ae.span_id
  JOIN passages p ON p.artifact_id = s.artifact_id
  JOIN chunks c ON c.passage_id = p.id
  WHERE a.source_chunk_id IS NULL
    AND GREATEST(p.char_start, s.start_offset) < LEAST(p.char_end, s.end_offset)
),
best_match AS (
  SELECT DISTINCT ON (assertion_id) assertion_id, chunk_id, overlap_ratio
  FROM candidate_overlaps
  WHERE overlap_ratio >= 0.8
  ORDER BY assertion_id, overlap_ratio DESC
)
UPDATE assertions a
SET source_chunk_id = bm.chunk_id
FROM best_match bm
WHERE a.id = bm.assertion_id;

-- ═══════════════════════════════════════════════════════════════════
-- 2. Sessions table + source_session_id on assertions
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  project TEXT NOT NULL,
  summary TEXT,
  payload JSONB NOT NULL,
  receipt_id UUID REFERENCES receipts(id),
  assertion_id UUID REFERENCES assertions(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sessions_namespace ON sessions(namespace_id);
CREATE INDEX idx_sessions_project ON sessions(project);

ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "sessions_select_ns" ON sessions
  FOR SELECT USING (namespace_id = ANY(user_namespace_ids()));
CREATE POLICY "sessions_insert_ns" ON sessions
  FOR INSERT WITH CHECK (namespace_id = ANY(user_namespace_ids()));

-- Add source_session_id to assertions
ALTER TABLE assertions ADD COLUMN IF NOT EXISTS source_session_id UUID REFERENCES sessions(id);

-- Backfill: link existing session_state assertions to sessions table
-- by creating session rows from existing session_state assertions
WITH session_assertions AS (
  SELECT id, namespace_id, object, recorded_at,
         (object->>'project') AS project,
         (object->>'summary') AS summary
  FROM assertions
  WHERE predicate = 'session_state'
    AND status = 'active'
    AND slot_key LIKE 'session|latest|%'
),
inserted_sessions AS (
  INSERT INTO sessions (namespace_id, project, summary, payload, assertion_id, created_at)
  SELECT namespace_id, COALESCE(project, 'unknown'), summary, object, id, recorded_at
  FROM session_assertions
  ON CONFLICT DO NOTHING
  RETURNING id, assertion_id
)
UPDATE assertions a
SET source_session_id = s.id
FROM inserted_sessions s
WHERE a.id = s.assertion_id;
