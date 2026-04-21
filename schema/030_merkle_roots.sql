-- Phase 2.8.5.4: Merkle root table for hourly receipt batching
-- Structure designed for future batched-Merkle proof migration.
-- Not exposed to clients yet.

CREATE TABLE merkle_roots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  root_hash TEXT NOT NULL,
  signature TEXT NOT NULL,
  receipt_count INT NOT NULL,
  receipt_ids UUID[] NOT NULL,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_merkle_roots_period ON merkle_roots(period_start DESC);

ALTER TABLE merkle_roots ENABLE ROW LEVEL SECURITY;

-- Only service role writes. No anon/authenticated access needed yet.
-- (service_role bypasses RLS inherently)
