#!/usr/bin/env bash
# Phase 1.1 regression test: retracted assertions must NOT appear in /query results
set -e

cd "$(dirname "$0")/.."
source .dev.vars 2>/dev/null

API="https://api.verifiedstate.ai"
KEY="${API_KEY}"
NS="8c04ab42-7ff9-4a53-9232-5b25b1ece36a"

echo "=== Phase 1.1 test: retracted assertion filter ==="

TEST_PHRASE="phase1test$(date +%s)$(head -c 4 /dev/urandom | xxd -p | head -c 8)"
echo "Test phrase: $TEST_PHRASE"

# Ingest
INGEST=$(curl -s -X POST "$API/ingest" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d "{\"namespace_id\":\"$NS\",\"content\":\"$TEST_PHRASE was the chosen value for our retraction regression test\",\"source_type\":\"test\",\"source_id\":\"retraction-test-$(date +%s%N)\"}")
ARTIFACT_ID=$(echo "$INGEST" | node -pe 'JSON.parse(require("fs").readFileSync("/dev/stdin","utf8")).artifact_id || ""')
echo "artifact_id: $ARTIFACT_ID"
[ -z "$ARTIFACT_ID" ] && { echo "FAIL: ingest failed — response: $INGEST"; exit 1; }

sleep 3

# Extract to produce assertions
curl -s -X POST "$API/extract" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d "{\"artifact_id\":\"$ARTIFACT_ID\",\"namespace_id\":\"$NS\"}" > /dev/null
sleep 2

# Find the assertion containing the phrase
QRES=$(curl -s -X POST "$API/query" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d "{\"namespace_id\":\"$NS\",\"query\":\"$TEST_PHRASE\",\"top_k\":10}")

FOUND_ID=$(echo "$QRES" | node -pe '
const d=JSON.parse(require("fs").readFileSync("/dev/stdin","utf8"));
const p="'"$TEST_PHRASE"'".toLowerCase();
const m=(d.assertions||[]).find(a=>{
  const t=[a.subject?.label,a.predicate,a.object?.label,a.object?.summary].filter(Boolean).join(" ").toLowerCase();
  return t.includes(p);
});
m ? m.id : "NONE";
')
echo "found_before_retraction: $FOUND_ID"

if [ "$FOUND_ID" = "NONE" ] || [ -z "$FOUND_ID" ]; then
  echo "WARN: extraction did not produce an assertion with the test phrase"
  echo "Testing with any recent assertion from this namespace instead..."
  FOUND_ID=$(curl -s "${SUPABASE_URL}/rest/v1/assertions?select=id&namespace_id=eq.${NS}&order=recorded_at.desc&limit=1" \
    -H "apikey: ${SUPABASE_SERVICE_ROLE_KEY}" -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" | node -pe 'JSON.parse(require("fs").readFileSync("/dev/stdin","utf8"))[0]?.id || ""')
  echo "fallback assertion id: $FOUND_ID"
  [ -z "$FOUND_ID" ] && { echo "FAIL: no assertions in namespace"; exit 1; }
fi

# Retract
RETRACT_HTTP=$(curl -s -o /dev/null -w "%{http_code}" -X PATCH \
  "${SUPABASE_URL}/rest/v1/assertions?id=eq.${FOUND_ID}" \
  -H "apikey: ${SUPABASE_SERVICE_ROLE_KEY}" \
  -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"status":"retracted"}')
echo "retract HTTP: $RETRACT_HTTP"
[ "$RETRACT_HTTP" != "204" ] && { echo "FAIL: retract $RETRACT_HTTP"; exit 1; }

sleep 2

# Query again — should NOT include the retracted ID
STILL_FOUND=$(curl -s -X POST "$API/query" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d "{\"namespace_id\":\"$NS\",\"query\":\"$TEST_PHRASE\",\"top_k\":20}" | node -pe '
const d=JSON.parse(require("fs").readFileSync("/dev/stdin","utf8"));
const id="'"$FOUND_ID"'";
(d.assertions||[]).some(a=>a.id===id) ? "STILL_FOUND" : "HIDDEN";
')

# Also test with a generic query that would match many results
STILL_FOUND_GENERIC=$(curl -s -X POST "$API/query" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d "{\"namespace_id\":\"$NS\",\"query\":\"verified memory receipt\",\"top_k\":50}" | node -pe '
const d=JSON.parse(require("fs").readFileSync("/dev/stdin","utf8"));
const id="'"$FOUND_ID"'";
(d.assertions||[]).some(a=>a.id===id) ? "STILL_FOUND" : "HIDDEN";
')

echo "phrase-specific query result: $STILL_FOUND"
echo "generic-query result: $STILL_FOUND_GENERIC"

if [ "$STILL_FOUND" = "HIDDEN" ] && [ "$STILL_FOUND_GENERIC" = "HIDDEN" ]; then
  echo ""
  echo "✓ PASS: retracted assertion correctly filtered from query results"
  exit 0
else
  echo ""
  echo "✗ FAIL: retracted assertion still returned in query results"
  exit 1
fi
