-- Foundational Lock #6: Chunks reference event_id
-- Every chunk can be traced back to the source event that produced it.
-- Nullable — existing chunks retain null. Zero data change.

ALTER TABLE chunks ADD COLUMN IF NOT EXISTS event_id uuid;

CREATE INDEX IF NOT EXISTS idx_chunks_event_id ON chunks (event_id) WHERE event_id IS NOT NULL;

COMMENT ON COLUMN chunks.event_id IS 'Source event that triggered chunk creation (null = pre-linkage or flag off)';
