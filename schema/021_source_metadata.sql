-- Phase 2.6.2: source_metadata jsonb on assertions
-- Additive migration. Old rows get NULL (default), which is handled gracefully.

ALTER TABLE assertions ADD COLUMN source_metadata JSONB DEFAULT NULL;

-- Index for filtering by source
CREATE INDEX idx_assertions_source ON assertions ((source_metadata->>'source'))
  WHERE source_metadata IS NOT NULL;
