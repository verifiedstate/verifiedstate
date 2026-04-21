-- Foundational Lock #7: Capability-based access control on the event ledger.
-- Additive migration. No existing data modified. All new columns are optional (nullable).
--
-- When encrypted_payload is non-null, the unencrypted before_state/after_state
-- fields are null. Existing events with all encryption fields null continue
-- working exactly as before.

-- Add encryption fields to events table
ALTER TABLE events ADD COLUMN IF NOT EXISTS encrypted_payload TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS encryption_key_id TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS required_capabilities JSONB;

-- Index for efficiently finding encrypted events that require specific capability types
CREATE INDEX IF NOT EXISTS idx_events_encrypted
  ON events(namespace_id)
  WHERE encrypted_payload IS NOT NULL;

-- Partial index on encryption_key_id for key rotation queries
CREATE INDEX IF NOT EXISTS idx_events_encryption_key_id
  ON events(encryption_key_id)
  WHERE encryption_key_id IS NOT NULL;

-- Comment on columns for documentation
COMMENT ON COLUMN events.encrypted_payload IS 'Base64url-encoded AES-GCM-256 ciphertext. When non-null, before_state and after_state are null.';
COMMENT ON COLUMN events.encryption_key_id IS 'Identifier for the namespace key used to derive the per-event encryption key via HKDF.';
COMMENT ON COLUMN events.required_capabilities IS 'JSON array of required capability descriptors, e.g. [{"event_type": "assertion:read"}]. Readers must present a valid capability token matching at least one.';
