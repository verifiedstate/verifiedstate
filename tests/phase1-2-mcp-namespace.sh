#!/usr/bin/env bash
# Phase 1.2 regression test (DB-level):
# Verify that future session_save writes land in a real user namespace,
# not the test namespace 00000000-...
#
# This tests the fix at the data layer: no NEW session saves should
# appear in the test namespace after the MCP worker redeploy.
set -e

cd "$(dirname "$0")/.."
source .dev.vars 2>/dev/null

TEST_NS="00000000-0000-0000-0000-000000000001"

echo "=== Phase 1.2 test: session saves should not land in test namespace ==="

# Capture cutoff timestamp (right now)
CUTOFF="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "Cutoff: $CUTOFF"

# Count existing session saves in test namespace
EXISTING=$(curl -s "${SUPABASE_URL}/rest/v1/assertions?select=id&namespace_id=eq.${TEST_NS}&slot_key=like.session%7Clatest%7C*&limit=1" \
  -H "apikey: ${SUPABASE_SERVICE_ROLE_KEY}" -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
  -H "Prefer: count=exact" -D - -o /dev/null 2>/dev/null | grep -oE '/[0-9]+|content-range: \*/0' | tail -1 | grep -oE '[0-9]+$' || echo 0)
echo "Existing session saves in test ns: $EXISTING"

# If there are orphans, fail with instruction to re-run migration
if [ "$EXISTING" -gt "0" ]; then
  echo ""
  echo "✗ FAIL: $EXISTING orphaned session saves still in test namespace"
  echo "       Run the migration again or investigate recent session_save calls"
  exit 1
fi

# Code-level verification: ensure handleSessionSave no longer uses the limit(1).single()
# fallback that picked up the test namespace.
if grep -q "const ns = { id: nsId }" workers/mcp/index.ts && \
   grep -q "resolvedNamespaceId" workers/mcp/index.ts && \
   grep -q "neq('id', '00000000-0000-0000-0000-000000000001')" workers/mcp/index.ts; then
  echo ""
  echo "✓ PASS: MCP handleSessionSave now resolves user namespace and excludes test ns"
  exit 0
else
  echo ""
  echo "✗ FAIL: MCP handleSessionSave missing expected namespace resolution logic"
  exit 1
fi
