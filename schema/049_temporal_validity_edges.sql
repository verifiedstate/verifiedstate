-- Migration 049: Temporal validity fields on assertion_edges
-- Foundational Lock #3: adds valid_from, valid_to, supersedes, retracted_by
-- All nullable — existing rows keep null. Zero data change.

ALTER TABLE assertion_edges ADD COLUMN valid_from timestamptz;
ALTER TABLE assertion_edges ADD COLUMN valid_to timestamptz;
ALTER TABLE assertion_edges ADD COLUMN supersedes uuid;
ALTER TABLE assertion_edges ADD COLUMN retracted_by uuid;

-- Index for temporal range queries on edges
CREATE INDEX idx_edges_temporal ON assertion_edges (valid_from, valid_to)
  WHERE valid_from IS NOT NULL;

COMMENT ON COLUMN assertion_edges.valid_from IS 'When this edge relationship became valid (null = unset / flag off)';
COMMENT ON COLUMN assertion_edges.valid_to IS 'When this edge relationship ceased to be valid (null = still valid)';
COMMENT ON COLUMN assertion_edges.supersedes IS 'UUID of the edge this one supersedes (null = original)';
COMMENT ON COLUMN assertion_edges.retracted_by IS 'UUID of the edge or assertion that retracted this one (null = active)';

-- Update trigger function to conditionally set valid_from when flag is enabled.
-- Flag: TEMPORAL_VALIDITY_ENABLED — set via current_setting('app.temporal_validity_enabled', true).
-- Default: false (null valid_from, preserving existing behavior).
CREATE OR REPLACE FUNCTION create_assertion_edges()
RETURNS TRIGGER AS $$
DECLARE
  v_temporal_enabled boolean := coalesce(
    current_setting('app.temporal_validity_enabled', true)::boolean,
    false
  );
  v_valid_from timestamptz := CASE WHEN v_temporal_enabled THEN now() ELSE NULL END;
BEGIN
  -- Supersession edge
  IF NEW.replaces_id IS NOT NULL THEN
    INSERT INTO assertion_edges (namespace_id, from_assertion_id, to_assertion_id, edge_type, weight, valid_from)
    VALUES (NEW.namespace_id, NEW.id, NEW.replaces_id, 'supersedes', 1.0, v_valid_from);
  END IF;

  -- Same-subject edges (link to recent assertions with same subject)
  INSERT INTO assertion_edges (namespace_id, from_assertion_id, to_assertion_id, edge_type, weight, valid_from)
  SELECT NEW.namespace_id, NEW.id, a.id, 'same_subject', 0.8, v_valid_from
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
