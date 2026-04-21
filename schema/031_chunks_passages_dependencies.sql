-- Phase 2.9.1: Chunks, passages, assertion_dependencies, and schema versioning
-- ADDITIVE ONLY. No existing rows modified. No existing columns altered.

-- ═══════════════════════════════════════════════════════════════════
-- 1. passages — byte-range references into raw artifacts
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE passages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artifact_id UUID NOT NULL REFERENCES artifacts(id),
  char_start INT NOT NULL,
  char_end INT NOT NULL,
  metadata JSONB,
  schema_version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT passages_range_valid CHECK (char_end > char_start)
);

CREATE INDEX idx_passages_artifact ON passages(artifact_id);

ALTER TABLE passages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "passages_select_via_artifact" ON passages
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM artifacts WHERE artifacts.id = passages.artifact_id
      AND artifacts.namespace_id = ANY(user_namespace_ids()))
  );
CREATE POLICY "passages_insert_via_artifact" ON passages
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM artifacts WHERE artifacts.id = passages.artifact_id
      AND artifacts.namespace_id = ANY(user_namespace_ids()))
  );

-- ═══════════════════════════════════════════════════════════════════
-- 2. chunks — derived content units from passages, with embeddings
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  passage_id UUID NOT NULL REFERENCES passages(id),
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  content TEXT NOT NULL,
  chunk_type TEXT NOT NULL DEFAULT 'paragraph',
  chunker_version TEXT NOT NULL DEFAULT '1.0.0',
  position INT NOT NULL DEFAULT 0,
  embedding vector(768),
  embedding_model TEXT,
  embedding_version TEXT,
  superseded_by_chunk_id UUID REFERENCES chunks(id),
  receipt_id UUID REFERENCES receipts(id),
  schema_version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chunks_type_valid CHECK (
    chunk_type IN ('paragraph', 'section', 'code_block', 'commit_hunk',
                   'frontmatter', 'wikilink_ref', 'heading', 'list', 'table')
  )
);

CREATE INDEX idx_chunks_namespace ON chunks(namespace_id);
CREATE INDEX idx_chunks_passage ON chunks(passage_id);
CREATE INDEX idx_chunks_type ON chunks(chunk_type);
CREATE INDEX idx_chunks_not_superseded ON chunks(namespace_id)
  WHERE superseded_by_chunk_id IS NULL;

ALTER TABLE chunks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "chunks_select_ns" ON chunks
  FOR SELECT USING (namespace_id = ANY(user_namespace_ids()));
CREATE POLICY "chunks_insert_ns" ON chunks
  FOR INSERT WITH CHECK (namespace_id = ANY(user_namespace_ids()));
CREATE POLICY "chunks_update_ns" ON chunks
  FOR UPDATE USING (namespace_id = ANY(user_namespace_ids()));

-- ═══════════════════════════════════════════════════════════════════
-- 3. chunk_embeddings — separate table for multi-model support
--    Single table with model_name + version columns (not per-model tables)
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE chunk_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chunk_id UUID NOT NULL REFERENCES chunks(id),
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  embedding vector(768),
  model_name TEXT NOT NULL DEFAULT 'bge-base-en-v1.5',
  model_version TEXT NOT NULL DEFAULT '1.0.0',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(chunk_id, model_name)
);

CREATE INDEX idx_chunk_embeddings_namespace ON chunk_embeddings(namespace_id);
CREATE INDEX idx_chunk_embeddings_chunk ON chunk_embeddings(chunk_id);

ALTER TABLE chunk_embeddings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "chunk_embeddings_select_ns" ON chunk_embeddings
  FOR SELECT USING (namespace_id = ANY(user_namespace_ids()));
CREATE POLICY "chunk_embeddings_insert_ns" ON chunk_embeddings
  FOR INSERT WITH CHECK (namespace_id = ANY(user_namespace_ids()));

-- ═══════════════════════════════════════════════════════════════════
-- 4. assertion_dependencies — derivation graph between assertions
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE assertion_dependencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_assertion_id UUID NOT NULL REFERENCES assertions(id),
  child_assertion_id UUID NOT NULL REFERENCES assertions(id),
  dependency_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT dep_type_valid CHECK (
    dependency_type IN ('derived_from', 'corroborated_by', 'contradicted_by', 'consolidated_from')
  ),
  CONSTRAINT no_self_dependency CHECK (parent_assertion_id != child_assertion_id),
  UNIQUE(parent_assertion_id, child_assertion_id, dependency_type)
);

CREATE INDEX idx_assertion_deps_parent ON assertion_dependencies(parent_assertion_id);
CREATE INDEX idx_assertion_deps_child ON assertion_dependencies(child_assertion_id);

ALTER TABLE assertion_dependencies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "assertion_deps_select_via_parent" ON assertion_dependencies
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM assertions WHERE assertions.id = assertion_dependencies.parent_assertion_id
      AND assertions.namespace_id = ANY(user_namespace_ids()))
  );
CREATE POLICY "assertion_deps_insert_via_parent" ON assertion_dependencies
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM assertions WHERE assertions.id = assertion_dependencies.parent_assertion_id
      AND assertions.namespace_id = ANY(user_namespace_ids()))
  );

-- ═══════════════════════════════════════════════════════════════════
-- 5. New columns on assertions — source_chunk_id + supersedes_id
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE assertions ADD COLUMN IF NOT EXISTS source_chunk_id UUID REFERENCES chunks(id);
ALTER TABLE assertions ADD COLUMN IF NOT EXISTS supersedes_id UUID REFERENCES assertions(id);

-- ═══════════════════════════════════════════════════════════════════
-- 6. schema_version on existing tables (default 1, no existing rows changed)
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE artifacts ADD COLUMN IF NOT EXISTS schema_version INT NOT NULL DEFAULT 1;
ALTER TABLE assertions ADD COLUMN IF NOT EXISTS schema_version INT NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN IF NOT EXISTS schema_version INT NOT NULL DEFAULT 1;

-- passages, chunks already have schema_version from their CREATE TABLE above

-- ═══════════════════════════════════════════════════════════════════
-- 7. source_type_category on artifacts
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE artifacts ADD COLUMN IF NOT EXISTS source_type_category TEXT NOT NULL DEFAULT 'content';

-- Constraint via CHECK (additive, doesn't affect existing rows since all default to 'content')
ALTER TABLE artifacts ADD CONSTRAINT artifacts_source_type_category_valid CHECK (
  source_type_category IN ('content', 'agent_instruction', 'code', 'conversation')
);

-- Index for filtering agent_instruction artifacts
CREATE INDEX idx_artifacts_source_type_category ON artifacts(source_type_category)
  WHERE source_type_category != 'content';

-- ═══════════════════════════════════════════════════════════════════
-- 8. Vector similarity search function for chunks (parallel to assertion search)
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION search_chunks_semantic(
  p_namespace_id UUID,
  p_query_embedding vector(768),
  p_match_limit INT DEFAULT 20,
  p_include_superseded BOOLEAN DEFAULT FALSE
)
RETURNS TABLE(chunk_id UUID, distance FLOAT) AS $$
  SELECT c.id AS chunk_id,
         (ce.embedding <=> p_query_embedding) AS distance
  FROM chunk_embeddings ce
  JOIN chunks c ON c.id = ce.chunk_id
  WHERE ce.namespace_id = p_namespace_id
    AND ce.embedding IS NOT NULL
    AND (p_include_superseded OR c.superseded_by_chunk_id IS NULL)
  ORDER BY ce.embedding <=> p_query_embedding
  LIMIT p_match_limit;
$$ LANGUAGE sql STABLE;
