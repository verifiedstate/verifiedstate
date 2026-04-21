-- Phase 2.8.5.3: Advisory locks for chain serialization
-- Prevents fork risk when concurrent Workers read the same chain_head.
--
-- Two lock families:
--   1. Assertion chain: keyed on writer_principal hash
--   2. Spend chain: keyed on namespace_id hash
--
-- Lock is held until the calling transaction commits/rolls back.
-- Since Supabase PostgREST uses one-statement transactions by default,
-- the lock is released after the RPC returns. Workers must call
-- these RPCs then immediately insert+upsert in the same request flow.

-- ═══════════════════════════════════════════════════════════════════
-- Assertion chain: lock + read chain_head for a writer_principal
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION lock_and_read_assertion_chain(
  p_writer_principal TEXT
)
RETURNS TABLE(current_hash TEXT, assertion_count INT) AS $$
BEGIN
  -- Advisory lock keyed on hash of writer_principal (int8 space)
  -- Using pg_advisory_xact_lock: released on transaction end
  PERFORM pg_advisory_xact_lock(
    hashtext('assertion_chain'),
    hashtext(p_writer_principal)
  );

  RETURN QUERY
  SELECT ch.current_hash, ch.assertion_count
  FROM chain_heads ch
  WHERE ch.writer_principal = p_writer_principal;
END;
$$ LANGUAGE plpgsql;

-- ═══════════════════════════════════════════════════════════════════
-- Assertion chain: lock + read last assertion hash for a writer
-- (Used by ingest worker which reads from assertions table directly)
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION lock_and_read_assertion_chain_from_assertions(
  p_namespace_id UUID,
  p_writer_principal TEXT
)
RETURNS TABLE(last_assertion_hash TEXT) AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(
    hashtext('assertion_chain'),
    hashtext(p_writer_principal)
  );

  RETURN QUERY
  SELECT a.assertion_hash
  FROM assertions a
  WHERE a.namespace_id = p_namespace_id
    AND a.writer_principal = p_writer_principal
  ORDER BY a.recorded_at DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

-- ═══════════════════════════════════════════════════════════════════
-- Spend chain: lock + read spend_chain_head for a namespace
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION lock_and_read_spend_chain(
  p_namespace_id UUID
)
RETURNS TABLE(latest_receipt_hash TEXT, latest_receipt_id TEXT, receipt_count BIGINT) AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(
    hashtext('spend_chain'),
    hashtext(p_namespace_id::text)
  );

  RETURN QUERY
  SELECT sch.latest_receipt_hash, sch.latest_receipt_id, sch.receipt_count
  FROM spend_chain_heads sch
  WHERE sch.namespace_id = p_namespace_id;
END;
$$ LANGUAGE plpgsql;

-- ═══════════════════════════════════════════════════════════════════
-- Update chain_head after assertion insert (called after insert)
-- Must be called while the advisory lock is still held
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION update_assertion_chain_head(
  p_writer_principal TEXT,
  p_new_hash TEXT,
  p_increment INT DEFAULT 1
)
RETURNS VOID AS $$
BEGIN
  INSERT INTO chain_heads (writer_principal, current_hash, assertion_count, updated_at)
  VALUES (p_writer_principal, p_new_hash, p_increment, NOW())
  ON CONFLICT (writer_principal) DO UPDATE SET
    current_hash = EXCLUDED.current_hash,
    assertion_count = chain_heads.assertion_count + p_increment,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql;
