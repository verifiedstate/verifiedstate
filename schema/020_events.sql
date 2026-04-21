-- Phase 2.6.1: Events table — first-class event log for entity state changes
-- Additive migration. No existing tables modified.

CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('created', 'updated', 'deleted', 'observed', 'inferred', 'imported', 'synced')),
  before_state JSONB,
  after_state JSONB,
  causal_parent_event_id UUID REFERENCES events(id),
  source TEXT NOT NULL,
  writer_id UUID NOT NULL,
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  policy_context JSONB
);

-- Indexes for common query patterns
CREATE INDEX idx_events_entity_id ON events(entity_id);
CREATE INDEX idx_events_timestamp ON events(timestamp DESC);
CREATE INDEX idx_events_namespace_id ON events(namespace_id);
CREATE INDEX idx_events_source ON events(source);
CREATE INDEX idx_events_event_type ON events(event_type);
CREATE INDEX idx_events_namespace_entity ON events(namespace_id, entity_id, timestamp DESC);
