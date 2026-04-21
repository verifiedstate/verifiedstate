-- Batch 4.2.9: Lenses for Stream mode

CREATE TABLE IF NOT EXISTS lenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  tags TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_lenses_user ON lenses(user_id);

ALTER TABLE lenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "lenses_select_own" ON lenses FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "lenses_insert_own" ON lenses FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "lenses_delete_own" ON lenses FOR DELETE USING (user_id = auth.uid());
