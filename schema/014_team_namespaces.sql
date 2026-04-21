-- Migration 014: Team namespace support
-- Adds team namespaces, memberships, and invite system

-- 1. Add columns to namespaces (owner_id TEXT stays as-is for backward compat)
ALTER TABLE namespaces ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'personal' CHECK (type IN ('personal', 'team'));
ALTER TABLE namespaces ADD COLUMN IF NOT EXISTS display_name TEXT;
ALTER TABLE namespaces ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE namespaces ADD COLUMN IF NOT EXISTS owner_user_id UUID;

-- 2. Teams table
CREATE TABLE IF NOT EXISTS teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace_id UUID NOT NULL REFERENCES namespaces(id),
  name TEXT NOT NULL,
  description TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(namespace_id)
);

-- 3. Team memberships
CREATE TABLE IF NOT EXISTS team_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id),
  user_id UUID NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member', 'read_only')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'removed')),
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  removed_at TIMESTAMPTZ,
  UNIQUE(team_id, user_id)
);

-- 4. Team invites
CREATE TABLE IF NOT EXISTS team_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id),
  token TEXT UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'),
  created_by UUID NOT NULL,
  expires_at TIMESTAMPTZ,
  max_uses INT,
  uses_count INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

-- 5. Indexes
CREATE INDEX IF NOT EXISTS idx_memberships_user_active ON team_memberships(user_id, status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_memberships_team_active ON team_memberships(team_id, status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_invites_token ON team_invites(token) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_namespaces_type ON namespaces(type);
CREATE INDEX IF NOT EXISTS idx_namespaces_owner_user ON namespaces(owner_user_id) WHERE owner_user_id IS NOT NULL;

-- 6. Backfill existing namespaces as personal
UPDATE namespaces SET type = 'personal' WHERE type IS NULL;
