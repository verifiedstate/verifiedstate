-- Batch 4.2.7: Spaces data model

CREATE TABLE IF NOT EXISTS spaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  order_index INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_spaces_user ON spaces(user_id, order_index);

ALTER TABLE spaces ENABLE ROW LEVEL SECURITY;
CREATE POLICY "spaces_select_own" ON spaces FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "spaces_insert_own" ON spaces FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "spaces_update_own" ON spaces FOR UPDATE USING (user_id = auth.uid());
CREATE POLICY "spaces_delete_own" ON spaces FOR DELETE USING (user_id = auth.uid());

-- Add space_id + model to conversations (nullable for backward compat)
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS space_id UUID REFERENCES spaces(id);
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS model_used TEXT;

CREATE INDEX idx_conversations_space ON conversations(space_id, created_at);
