#!/usr/bin/env bash
# Phase 1.4: per-user API keys work on /ingest /query /extract /mcp,
# master key works as admin fallback, invalid keys 401.
set -e

cd "$(dirname "$0")/.."
source .dev.vars 2>/dev/null

API="https://api.verifiedstate.ai"
MCP="https://mcp.verifiedstate.ai/mcp"
NS="8c04ab42-7ff9-4a53-9232-5b25b1ece36a"

USER_KEY=$(curl -s "${SUPABASE_URL}/rest/v1/api_keys?select=api_key&email=eq.vanbui@gmail.com&is_active=eq.true&limit=1" \
  -H "apikey: ${SUPABASE_SERVICE_ROLE_KEY}" -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
  | node -pe 'JSON.parse(require("fs").readFileSync("/dev/stdin","utf8"))[0]?.api_key || ""')
[ -z "$USER_KEY" ] && { echo "FAIL: no active user key"; exit 1; }

echo "=== Phase 1.4 test: per-user + master + invalid keys ==="
echo "user key: ${USER_KEY:0:15}..."
echo ""

PASS=0; FAIL=0
TMP=/tmp/p14-body.txt

# post METHOD URL TOKEN JSON → prints status, writes body to $TMP
post() {
  local method="$1" url="$2" token="$3" body="$4"
  if [ -n "$token" ]; then
    curl -s -o "$TMP" -w "%{http_code}" -X "$method" "$url" \
      -H "Authorization: Bearer $token" -H "Content-Type: application/json" \
      --data-raw "$body"
  else
    curl -s -o "$TMP" -w "%{http_code}" -X "$method" "$url" \
      -H "Content-Type: application/json" --data-raw "$body"
  fi
}

check() {
  local name="$1" expected="$2" actual="$3"
  if [ "$expected" = "$actual" ]; then
    echo "  ✓ $name: $actual"
    PASS=$((PASS+1))
  else
    echo "  ✗ $name: expected $expected, got $actual · $(cat $TMP 2>/dev/null | head -c 150)"
    FAIL=$((FAIL+1))
  fi
}

# ── Per-user key ──
echo "--- per-user key (expect 200) ---"
N=$(date +%s)-$$-$RANDOM
BODY="{\"namespace_id\":\"$NS\",\"content\":\"p14 user $N\",\"source_type\":\"test\",\"source_id\":\"p14-user-$N\"}"
check "ingest" 200 "$(post POST "$API/ingest" "$USER_KEY" "$BODY")"

BODY="{\"namespace_id\":\"$NS\",\"query\":\"p14 test query $N\",\"top_k\":3}"
check "query" 200 "$(post POST "$API/query" "$USER_KEY" "$BODY")"

BODY="{\"artifact_id\":\"00000000-0000-0000-0000-000000000001\",\"namespace_id\":\"$NS\"}"
EXT=$(post POST "$API/extract" "$USER_KEY" "$BODY")
if [ "$EXT" = "200" ] || [ "$EXT" = "404" ] || [ "$EXT" = "400" ]; then
  echo "  ✓ extract (auth passed): $EXT"
  PASS=$((PASS+1))
else
  echo "  ✗ extract: expected 200/404/400 (auth passed), got $EXT"
  FAIL=$((FAIL+1))
fi

BODY='{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
check "mcp tools/list" 200 "$(post POST "$MCP" "$USER_KEY" "$BODY")"

# ── Master key ──
echo ""
echo "--- master key (expect 200) ---"
N=$(date +%s)-$$-$RANDOM-m
BODY="{\"namespace_id\":\"$NS\",\"content\":\"p14 master $N\",\"source_type\":\"test\",\"source_id\":\"p14-master-$N\"}"
check "ingest/master" 200 "$(post POST "$API/ingest" "$API_KEY" "$BODY")"

BODY="{\"namespace_id\":\"$NS\",\"query\":\"master key query $N\",\"top_k\":3}"
check "query/master" 200 "$(post POST "$API/query" "$API_KEY" "$BODY")"

# ── Invalid ──
echo ""
echo "--- invalid key (expect 401) ---"
N=$(date +%s)-$$-$RANDOM-f
BODY="{\"namespace_id\":\"$NS\",\"content\":\"fake $N\",\"source_type\":\"test\",\"source_id\":\"fake-$N\"}"
check "ingest/fake" 401 "$(post POST "$API/ingest" "vs_live_totallyfakeinvalidkey" "$BODY")"

BODY="{\"namespace_id\":\"$NS\",\"query\":\"fake $N\",\"top_k\":3}"
check "query/fake" 401 "$(post POST "$API/query" "vs_live_totallyfakeinvalidkey" "$BODY")"

# ── No auth ──
echo ""
echo "--- no auth header (expect 401) ---"
N=$(date +%s)-$$-$RANDOM-n
BODY="{\"namespace_id\":\"$NS\",\"content\":\"none $N\",\"source_type\":\"test\",\"source_id\":\"none-$N\"}"
check "ingest/none" 401 "$(post POST "$API/ingest" "" "$BODY")"

echo ""
echo "=== PASS: $PASS · FAIL: $FAIL ==="
rm -f "$TMP"
[ "$FAIL" = "0" ] && exit 0 || exit 1
