-- Real-Time Delta — 4 new tables, 1 trigger function, 1 trigger
-- Additive only — no modifications to existing tables or triggers

-- TABLE 1: current_state (materialized current state — one row per active slot per namespace)
CREATE TABLE current_state (
  namespace_id UUID NOT NULL,
  slot_key TEXT NOT NULL,
  assertion_id UUID REFERENCES assertions(id) NOT NULL,
  subject JSONB NOT NULL,
  predicate TEXT NOT NULL,
  object JSONB NOT NULL,
  confidence FLOAT NOT NULL,
  status TEXT NOT NULL,
  verification_status TEXT,
  valid_from TIMESTAMPTZ NOT NULL,
  has_conflict BOOLEAN DEFAULT FALSE,
  conflict_set_id UUID,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (namespace_id, slot_key)
);

-- TABLE 2: entity_timeline (sorted state changes per entity)
CREATE TABLE entity_timeline (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL,
  entity_id TEXT NOT NULL,
  slot_key TEXT NOT NULL,
  assertion_id UUID REFERENCES assertions(id) NOT NULL,
  event_type TEXT NOT NULL,
  old_value JSONB,
  new_value JSONB,
  confidence FLOAT,
  recorded_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_timeline_entity ON entity_timeline (namespace_id, entity_id, recorded_at DESC);

-- TABLE 3: conflict_queue (unresolved disputes)
CREATE TABLE conflict_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL,
  conflict_set_id UUID REFERENCES conflict_sets(id) NOT NULL,
  slot_key TEXT NOT NULL,
  competing_count INT NOT NULL,
  oldest_dispute_at TIMESTAMPTZ NOT NULL,
  severity TEXT DEFAULT 'normal',
  resolved BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_conflict_queue_unresolved ON conflict_queue (namespace_id, resolved) WHERE resolved = FALSE;

-- TABLE 4: delta_sequence (broadcast sequence numbers per namespace)
CREATE TABLE delta_sequence (
  namespace_id UUID NOT NULL,
  seq BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (namespace_id)
);

-- TRIGGER FUNCTION: update_materialized_views
CREATE OR REPLACE FUNCTION update_materialized_views()
RETURNS TRIGGER AS $$
DECLARE
  current_seq BIGINT;
BEGIN
  -- 1. Update current_state projection
  INSERT INTO current_state (namespace_id, slot_key, assertion_id, subject, predicate, object, confidence, status, valid_from, updated_at)
  VALUES (NEW.namespace_id, NEW.slot_key, NEW.id, NEW.subject, NEW.predicate, NEW.object, NEW.confidence, NEW.status, NEW.valid_from, NOW())
  ON CONFLICT (namespace_id, slot_key) DO UPDATE SET
    assertion_id = NEW.id,
    subject = NEW.subject,
    predicate = NEW.predicate,
    object = NEW.object,
    confidence = NEW.confidence,
    status = NEW.status,
    valid_from = NEW.valid_from,
    updated_at = NOW()
  WHERE NEW.status NOT IN ('retracted', 'falsified', 'expired', 'superseded');

  -- 2. Add to entity timeline
  INSERT INTO entity_timeline (namespace_id, entity_id, slot_key, assertion_id, event_type, new_value, confidence, recorded_at)
  VALUES (
    NEW.namespace_id,
    NEW.subject::text,
    NEW.slot_key,
    NEW.id,
    CASE
      WHEN NEW.replaces_id IS NOT NULL THEN 'updated'
      WHEN NEW.status = 'retracted' THEN 'retracted'
      WHEN NEW.status = 'disputed' THEN 'disputed'
      ELSE 'created'
    END,
    NEW.object,
    NEW.confidence,
    NOW()
  );

  -- 3. Update delta sequence
  INSERT INTO delta_sequence (namespace_id, seq)
  VALUES (NEW.namespace_id, 1)
  ON CONFLICT (namespace_id) DO UPDATE SET seq = delta_sequence.seq + 1;

  SELECT seq INTO current_seq FROM delta_sequence WHERE namespace_id = NEW.namespace_id;

  -- 4. Broadcast delta via pg_notify
  PERFORM pg_notify(
    'assertion_deltas',
    json_build_object(
      'namespace_id', NEW.namespace_id,
      'slot_key', NEW.slot_key,
      'assertion_id', NEW.id,
      'subject', NEW.subject,
      'predicate', NEW.predicate,
      'object', NEW.object,
      'status', NEW.status,
      'confidence', NEW.confidence,
      'replaces_id', NEW.replaces_id,
      'seq', current_seq,
      'event', CASE
        WHEN NEW.replaces_id IS NOT NULL THEN 'updated'
        WHEN NEW.status = 'retracted' THEN 'retracted'
        ELSE 'created'
      END
    )::text
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_materialized_views
AFTER INSERT ON assertions
FOR EACH ROW EXECUTE FUNCTION update_materialized_views();

-- RLS
ALTER TABLE current_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE entity_timeline ENABLE ROW LEVEL SECURITY;
ALTER TABLE conflict_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE delta_sequence ENABLE ROW LEVEL SECURITY;

-- current_state: SELECT only (trigger writes)
CREATE POLICY "current_state_select" ON current_state FOR SELECT USING (true);

-- entity_timeline: SELECT only (trigger writes)
CREATE POLICY "entity_timeline_select" ON entity_timeline FOR SELECT USING (true);

-- conflict_queue: SELECT + INSERT + UPDATE
CREATE POLICY "conflict_queue_select" ON conflict_queue FOR SELECT USING (true);
CREATE POLICY "conflict_queue_insert" ON conflict_queue FOR INSERT WITH CHECK (true);
CREATE POLICY "conflict_queue_update" ON conflict_queue FOR UPDATE USING (true);

-- delta_sequence: SELECT only (trigger writes)
CREATE POLICY "delta_sequence_select" ON delta_sequence FOR SELECT USING (true);
