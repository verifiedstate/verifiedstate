-- 016_webhooks.sql — webhook endpoints for event delivery

CREATE TABLE IF NOT EXISTS webhook_endpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  url TEXT NOT NULL,
  events TEXT[] NOT NULL DEFAULT '{ingest}',
  secret TEXT, -- optional HMAC signing secret
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_webhook_endpoints_ns ON webhook_endpoints(namespace_id) WHERE active = true;

ALTER TABLE webhook_endpoints ENABLE ROW LEVEL SECURITY;
