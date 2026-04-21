-- Phase 1: Conversations mode — auto-tags on conversations

-- Add tags + title to conversations for filtering and display
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}';
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS title TEXT;

CREATE INDEX IF NOT EXISTS idx_conversations_tags ON conversations USING gin(tags);

-- Migrate: convert existing space names to tags on their conversations
UPDATE conversations c
SET tags = ARRAY[s.name]
FROM spaces s
WHERE c.space_id = s.id
  AND (c.tags IS NULL OR c.tags = '{}');
