-- Migration 013: Change embedding dimension from 1024 to 768 for Cloudflare Workers AI bge-base-en-v1.5
-- Existing 1024-dim embeddings will be nulled out and need backfill

-- Null out existing embeddings (incompatible dimension)
UPDATE assertions SET embedding = NULL WHERE embedding IS NOT NULL;

-- Change column type
ALTER TABLE assertions ALTER COLUMN embedding TYPE vector(768);

-- Recreate semantic search function with 768-dim
CREATE OR REPLACE FUNCTION search_assertions_semantic(
  p_namespace_id UUID,
  p_query_embedding vector(768),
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

GRANT EXECUTE ON FUNCTION search_assertions_semantic(
  UUID, vector(768), INT, TEXT, TEXT, BOOLEAN
) TO anon, authenticated, service_role;
