-- Foundational Lock #3: Temporal validity fields on assertion_edges
-- Adds valid_from, valid_to, supersedes, retracted_by for relationship lifecycle tracking.
-- All nullable — existing rows retain null values. Zero data change.

ALTER TABLE assertion_edges ADD COLUMN IF NOT EXISTS valid_from timestamptz;
ALTER TABLE assertion_edges ADD COLUMN IF NOT EXISTS valid_to timestamptz;
ALTER TABLE assertion_edges ADD COLUMN IF NOT EXISTS supersedes uuid;
ALTER TABLE assertion_edges ADD COLUMN IF NOT EXISTS retracted_by uuid;

-- Index for temporal queries (filter out historical relationships)
CREATE INDEX IF NOT EXISTS idx_assertion_edges_valid_to ON assertion_edges (valid_to) WHERE valid_to IS NULL;

COMMENT ON COLUMN assertion_edges.valid_from IS 'Timestamp when this relationship became valid';
COMMENT ON COLUMN assertion_edges.valid_to IS 'Timestamp when this relationship was superseded or retracted (null = current)';
COMMENT ON COLUMN assertion_edges.supersedes IS 'UUID of the relationship this one replaces';
COMMENT ON COLUMN assertion_edges.retracted_by IS 'UUID of the event/action that retracted this relationship';

-- BEFORE INSERT trigger on assertion_edges: unconditionally set valid_from.
-- This covers ALL insert paths (direct SQL, trigger-created, worker-created).
CREATE OR REPLACE FUNCTION public.set_assertion_edge_valid_from()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.valid_from IS NULL THEN
    NEW.valid_from := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_set_valid_from
  BEFORE INSERT ON assertion_edges
  FOR EACH ROW
  EXECUTE FUNCTION set_assertion_edge_valid_from();

-- Also update the assertions→edges trigger to pass valid_from explicitly.
CREATE OR REPLACE FUNCTION public.create_assertion_edges()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.replaces_id IS NOT NULL THEN
    INSERT INTO assertion_edges (namespace_id, from_assertion_id, to_assertion_id, edge_type, weight, valid_from)
    VALUES (NEW.namespace_id, NEW.id, NEW.replaces_id, 'supersedes', 1.0, now());
  END IF;

  INSERT INTO assertion_edges (namespace_id, from_assertion_id, to_assertion_id, edge_type, weight, valid_from)
  SELECT NEW.namespace_id, NEW.id, a.id, 'same_subject', 0.8, now()
  FROM assertions a
  WHERE a.namespace_id = NEW.namespace_id
    AND a.subject = NEW.subject
    AND a.id != NEW.id
    AND a.status NOT IN ('retracted', 'falsified')
  ORDER BY a.recorded_at DESC
  LIMIT 10;

  RETURN NEW;
END;
$$;
