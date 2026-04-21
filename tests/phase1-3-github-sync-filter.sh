#!/usr/bin/env bash
# Phase 1.3 regression test: smart bot filter + service-binding ingest.
# Code-level checks; acceptance requires user to trigger 3 real repo syncs.
set -e

cd "$(dirname "$0")/.."

echo "=== Phase 1.3 test: GitHub sync filter logic ==="

# ── Noise bot allowlist ──
if grep -q "NOISE_BOTS = new Set" workers/dashboard/index.ts && \
   grep -q "dependabot\[bot\]" workers/dashboard/index.ts && \
   grep -q "renovate\[bot\]" workers/dashboard/index.ts && \
   grep -q "github-actions\[bot\]" workers/dashboard/index.ts; then
  echo "✓ NOISE_BOTS allowlist present (dependabot, renovate, github-actions, ...)"
else
  echo "✗ FAIL: NOISE_BOTS allowlist missing or incomplete"
  exit 1
fi

# ── Old blanket bot skip removed ──
if grep -qE "author\?\.login\?\.endsWith\('\\\[bot\\\]'\)\s*\)\s*\{\s*skipped\+\+;\s*continue" workers/dashboard/index.ts; then
  echo "✗ FAIL: blanket '[bot]' skip is still present — should only skip NOISE_BOTS"
  exit 1
else
  echo "✓ Blanket '[bot]' skip removed — non-noise bots are ingested"
fi

# ── Service binding to avoid 522 ──
if grep -q "INGEST_WORKER: Fetcher" workers/dashboard/index.ts && \
   grep -q 'binding = "INGEST_WORKER"' workers/dashboard/wrangler.toml && \
   grep -q 'service = "verified-memory-ingest"' workers/dashboard/wrangler.toml; then
  echo "✓ INGEST_WORKER service binding wired (no more 522)"
else
  echo "✗ FAIL: INGEST_WORKER service binding not configured"
  exit 1
fi

# ── ingestViaApi accepts the fetcher ──
if grep -q "ingestViaApi(" workers/dashboard/index.ts && \
   grep -qE "fetcher\?:\s*Fetcher" workers/dashboard/index.ts && \
   grep -q "env.INGEST_WORKER" workers/dashboard/index.ts; then
  echo "✓ ingestViaApi uses Fetcher service binding when provided"
else
  echo "✗ FAIL: ingestViaApi not wired to accept Fetcher"
  exit 1
fi

# ── Bot-authored tagging in content ──
# Metadata column is a future enhancement; for now bot authorship is tagged
# inline in the content string so queries can match by text.
if grep -q 'botTag(author)' workers/dashboard/index.ts && \
   grep -q 'isBotAuthor(author) ? `\[bot: ${author}\]' workers/dashboard/index.ts; then
  echo "✓ Bot-authored items tagged inline as [bot: name] in content"
else
  echo "✗ FAIL: bot-author tagging missing from content"
  exit 1
fi

# ── Debug output still present ──
if grep -q "First commit keys" workers/dashboard/index.ts && \
   grep -q "Bot-authored commits ingested" workers/dashboard/index.ts; then
  echo "✓ Sync debug output includes bot-author counter"
else
  echo "✗ FAIL: debug output incomplete"
  exit 1
fi

echo ""
echo "✓ PASS: sync filter code-level checks pass"
echo ""
echo "User acceptance: click 'Sync now' on 3 real repos and confirm:"
echo "  1. vs-whatsapp-bot syncs its 2 human commits (expect 2 ingested, 0 errors)"
echo "  2. quorm-8d7467b8 ingests most lovable-dev[bot] commits (not all skipped)"
echo "  3. a third non-empty repo also ingests >0 items"
exit 0
