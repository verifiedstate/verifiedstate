-- Batch 4.2: Conversations table for chat persistence

CREATE TABLE IF NOT EXISTS conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL,
  user_id UUID NOT NULL,
  namespace_id UUID REFERENCES namespaces(id),
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
  content TEXT NOT NULL,
  tool_calls JSONB,
  model TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_conversations_conv ON conversations(conversation_id, created_at);
CREATE INDEX idx_conversations_user ON conversations(user_id);

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "conversations_select_own" ON conversations
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "conversations_insert_own" ON conversations
  FOR INSERT WITH CHECK (user_id = auth.uid());
