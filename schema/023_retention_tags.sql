-- Phase 2.6.4: Retention tags on artifacts
-- Additive. Old rows get sensible defaults (permanent/medium/hot).

ALTER TABLE artifacts ADD COLUMN retention_class TEXT DEFAULT 'permanent';
ALTER TABLE artifacts ADD COLUMN semantic_priority TEXT DEFAULT 'medium';
ALTER TABLE artifacts ADD COLUMN retrieval_default TEXT DEFAULT 'hot';

-- Constrain valid values
ALTER TABLE artifacts ADD CONSTRAINT chk_retention_class
  CHECK (retention_class IN ('permanent', 'long', 'short'));
ALTER TABLE artifacts ADD CONSTRAINT chk_semantic_priority
  CHECK (semantic_priority IN ('high', 'medium', 'low'));
ALTER TABLE artifacts ADD CONSTRAINT chk_retrieval_default
  CHECK (retrieval_default IN ('hot', 'warm', 'cold', 'hidden'));

-- Index for query filtering
CREATE INDEX idx_artifacts_retrieval ON artifacts(retrieval_default);
