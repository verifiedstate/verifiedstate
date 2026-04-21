#!/usr/bin/env bash
# Phase 1.3.5: concurrency-limited ingest with 429 retry + exponential backoff
# for other transient errors. Code-level checks.
set -e

cd "$(dirname "$0")/.."

echo "=== Phase 1.3.5 test: throttle + retry/backoff ==="

FILE=workers/dashboard/index.ts

# ── Retry helper ──
if grep -q 'function ingestWithRetry' "$FILE" && \
   grep -q 'maxRetries' "$FILE"; then
  echo "✓ ingestWithRetry exists with maxRetries parameter"
else
  echo "✗ FAIL: ingestWithRetry not defined"; exit 1
fi

# ── 429 handling with retry_after ──
if grep -q "outcome: 'rate_limited'" "$FILE" && \
   grep -q "Retry-After" "$FILE" && \
   grep -q "retry_after" "$FILE"; then
  echo "✓ 429 handling reads Retry-After header and body.retry_after"
else
  echo "✗ FAIL: 429 handling missing"; exit 1
fi

# ── Exponential backoff on non-429 errors ──
if grep -q "250 \* Math.pow(2, attempt)" "$FILE"; then
  echo "✓ Exponential backoff (250ms base) on transient errors"
else
  echo "✗ FAIL: exponential backoff missing"; exit 1
fi

# ── Concurrency pool ──
if grep -q "function processWithLimit" "$FILE" && \
   grep -qE "processWithLimit\(queue,\s*[0-9]+" "$FILE"; then
  echo "✓ processWithLimit semaphore with fixed concurrency"
else
  echo "✗ FAIL: processWithLimit not wired"; exit 1
fi

# ── Stagger between calls to smooth bursts ──
if grep -q "200.*stagger" "$FILE" || grep -qE "setTimeout\(r, 200\)" "$FILE"; then
  echo "✓ 200ms stagger between in-flight calls"
else
  echo "✗ FAIL: no stagger — concurrent burst will hit 429 immediately"; exit 1
fi

# ── Debug surfaces retry count ──
if grep -q "Retries: " "$FILE" && grep -q "retries=" "$FILE"; then
  echo "✓ Debug output reports retry count (so user can see throttling events)"
else
  echo "✗ FAIL: retries not surfaced in debug"; exit 1
fi

# ── Existing behavior still compiles ──
if npx wrangler deploy --dry-run --config workers/dashboard/wrangler.toml >/dev/null 2>&1; then
  echo "✓ Dashboard worker compiles"
else
  echo "✗ FAIL: dashboard worker doesn't compile"; exit 1
fi

# ── Prior Phase 1 tests still green ──
if ./tests/phase1-3-github-sync-filter.sh >/dev/null 2>&1; then
  echo "✓ Phase 1.3 (bot filter + binding) still passes"
else
  echo "✗ FAIL: Phase 1.3 regressed"; exit 1
fi

echo ""
echo "✓ PASS: throttle + retry logic in place"
echo ""
echo "User acceptance:"
echo "  Re-sync quorm-8d7467b8 — expect synced near 1000, errors near 0,"
echo "  debug showing Retries: N indicating backoff fired. Same for goose."
echo "  vs-whatsapp-bot should still sync 2/2."
exit 0
