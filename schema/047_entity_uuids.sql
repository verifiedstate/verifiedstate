-- Foundational Lock #2: Entity/Concept stable UUIDs
-- Additive only — no existing rows modified

-- Entity type enum
DO $$ BEGIN
  CREATE TYPE entity_type AS ENUM ('concept', 'project', 'person', 'decision', 'artifact_kind');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Entities table: canonical registry of concepts/projects/people/decisions
CREATE TABLE IF NOT EXISTS entities (
  entity_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_key TEXT NOT NULL UNIQUE,
  entity_type entity_type NOT NULL DEFAULT 'concept',
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  namespace_id UUID REFERENCES namespaces(id),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- Index for case-insensitive lookups (canonical_key is stored lowercase)
CREATE INDEX IF NOT EXISTS idx_entities_canonical_key_lower
  ON entities (LOWER(canonical_key));

CREATE INDEX IF NOT EXISTS idx_entities_namespace
  ON entities (namespace_id);

CREATE INDEX IF NOT EXISTS idx_entities_type
  ON entities (entity_type);

-- Add optional entity_id to chunks (nullable, backward compatible)
ALTER TABLE chunks
  ADD COLUMN IF NOT EXISTS entity_id UUID REFERENCES entities(entity_id);

-- Add optional entity_ids (jsonb array) to events (nullable, backward compatible)
-- Note: events already has entity_id (text) for a different purpose;
-- entity_ids (jsonb) stores linked entity UUIDs from the entities table
ALTER TABLE events
  ADD COLUMN IF NOT EXISTS entity_ids JSONB;

-- Entity resolver: upsert with case-insensitive canonical_key
-- Returns the stable entity_id for a given key string
CREATE OR REPLACE FUNCTION resolve_entity(
  p_key TEXT,
  p_type entity_type DEFAULT 'concept',
  p_namespace_id UUID DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
  v_entity_id UUID;
  v_canonical TEXT;
BEGIN
  v_canonical := LOWER(TRIM(p_key));

  INSERT INTO entities (canonical_key, entity_type, namespace_id, metadata)
  VALUES (v_canonical, p_type, p_namespace_id, p_metadata)
  ON CONFLICT (canonical_key) DO UPDATE
    SET last_seen_at = NOW(),
        metadata = entities.metadata || EXCLUDED.metadata
  RETURNING entity_id INTO v_entity_id;

  RETURN v_entity_id;
END;
$$;

GRANT EXECUTE ON FUNCTION resolve_entity(TEXT, entity_type, UUID, JSONB)
  TO anon, authenticated, service_role;

-- Batch resolver: resolve multiple entity keys in one call
CREATE OR REPLACE FUNCTION resolve_entities(
  p_keys TEXT[],
  p_type entity_type DEFAULT 'concept',
  p_namespace_id UUID DEFAULT NULL
)
RETURNS TABLE (canonical_key TEXT, entity_id UUID)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT e.canonical_key, e.entity_id
  FROM unnest(p_keys) AS k(key_text)
  CROSS JOIN LATERAL (
    SELECT * FROM resolve_entity(k.key_text, p_type, p_namespace_id) AS eid
  ) AS resolved(eid)
  JOIN entities e ON e.entity_id = resolved.eid;
END;
$$;

GRANT EXECUTE ON FUNCTION resolve_entities(TEXT[], entity_type, UUID)
  TO anon, authenticated, service_role;

-- RLS policies for entities table
ALTER TABLE entities ENABLE ROW LEVEL SECURITY;
CREATE POLICY entities_insert_all ON entities FOR INSERT WITH CHECK (true);
CREATE POLICY entities_select_all ON entities FOR SELECT USING (true);
CREATE POLICY entities_update_all ON entities FOR UPDATE USING (true) WITH CHECK (true);
