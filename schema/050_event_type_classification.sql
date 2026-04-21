-- Foundational Lock #4: Event type classification on ingest
-- Adds event_type_classified for rule-based event categorization.
-- Nullable — existing rows retain null. Zero data change.

ALTER TABLE events ADD COLUMN IF NOT EXISTS event_type_classified text;

CREATE INDEX IF NOT EXISTS idx_events_type_classified ON events (event_type_classified)
  WHERE event_type_classified IS NOT NULL;

COMMENT ON COLUMN events.event_type_classified IS 'Rule-based classification: observed/asserted/retracted/superseded/contradicted/consolidated/proposed/validated/system/other';
