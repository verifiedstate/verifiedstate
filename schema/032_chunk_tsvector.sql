-- Phase 2.9.4: Full-text search on chunks for BM25-style keyword retrieval

-- Generated tsvector column for BM25-style search
ALTER TABLE chunks ADD COLUMN IF NOT EXISTS search_tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('english', content)) STORED;

-- GIN index for fast keyword search
CREATE INDEX IF NOT EXISTS idx_chunks_search_tsv ON chunks USING gin(search_tsv);

-- RPC: BM25-style search on chunks via ts_rank
CREATE OR REPLACE FUNCTION search_chunks_bm25(
  p_namespace_id UUID,
  p_query TEXT,
  p_match_limit INT DEFAULT 30,
  p_include_superseded BOOLEAN DEFAULT FALSE
)
RETURNS TABLE(chunk_id UUID, rank REAL) AS $$
  SELECT c.id AS chunk_id,
         ts_rank_cd(c.search_tsv, websearch_to_tsquery('english', p_query)) AS rank
  FROM chunks c
  WHERE c.namespace_id = p_namespace_id
    AND c.search_tsv @@ websearch_to_tsquery('english', p_query)
    AND (p_include_superseded OR c.superseded_by_chunk_id IS NULL)
  ORDER BY rank DESC
  LIMIT p_match_limit;
$$ LANGUAGE sql STABLE;
