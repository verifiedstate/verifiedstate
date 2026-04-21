-- Foundational Lock #5: Query log with predicted class labels
-- Additive only — no existing rows modified

CREATE TABLE IF NOT EXISTS query_log (
  query_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  query_text TEXT NOT NULL,
  namespace_id UUID,
  user_id UUID,
  predicted_class TEXT NOT NULL DEFAULT 'unclassified',
  classified_by TEXT NOT NULL DEFAULT 'rule_based',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  latency_ms INTEGER,
  top_k_returned INTEGER,
  router_version TEXT DEFAULT 'v1'
);

-- Index for analytics queries
CREATE INDEX IF NOT EXISTS idx_query_log_namespace_created
  ON query_log (namespace_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_query_log_class
  ON query_log (predicted_class);

CREATE INDEX IF NOT EXISTS idx_query_log_created
  ON query_log (created_at DESC);

-- RLS policies for query_log
ALTER TABLE query_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY query_log_insert_all ON query_log FOR INSERT WITH CHECK (true);
CREATE POLICY query_log_select_all ON query_log FOR SELECT USING (true);
