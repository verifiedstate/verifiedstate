#!/usr/bin/env bash
# Phase 2: gbrain markdown parser unit tests (TypeScript compiled via esbuild, node run)
set -e

cd "$(dirname "$0")/.."

echo "=== Phase 2 test: gbrain parser ==="

# Build the parser to a temporary JS file
TMP=$(mktemp -d)
trap "rm -rf $TMP" EXIT

npx esbuild shared/gbrain-parser.ts \
  --bundle --platform=node --format=cjs \
  --outfile="$TMP/parser.js" >/dev/null 2>&1

# Run inline test cases
node -e "
const p = require('$TMP/parser.js');
let pass=0, fail=0;
function assert(name, cond, actual) {
  if (cond) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗', name, '· got:', JSON.stringify(actual)); }
}

// 1. No frontmatter → body-only
const r1 = p.parseGbrainMarkdown('notes/postgres.md', '# Postgres\nWe picked it for pgvector.');
assert('no frontmatter: subject from filename', r1.subject === 'postgres', r1.subject);
assert('no frontmatter: hadFrontmatter false', r1.hadFrontmatter === false, r1.hadFrontmatter);
assert('no frontmatter: body preserved', r1.body.includes('pgvector'), r1.body);

// 2. Simple frontmatter with compiled_truth
const r2 = p.parseGbrainMarkdown('a.md', \`---
subject: \"Postgres Decision\"
compiled_truth: \"We chose Postgres because of pgvector.\"
---
body content
\`);
assert('frontmatter: compiled_truth set', r2.compiled_truth === 'We chose Postgres because of pgvector.', r2.compiled_truth);
assert('frontmatter: subject from fm', r2.subject === 'Postgres Decision', r2.subject);
assert('frontmatter: hadFrontmatter true', r2.hadFrontmatter === true, r2.hadFrontmatter);
assert('frontmatter: body stripped', r2.body === 'body content', r2.body);

// 3. Block scalar compiled_truth
const r3 = p.parseGbrainMarkdown('b.md', \`---
compiled_truth: |
  Multi-line
  truth value
---
rest
\`);
assert('block scalar: preserves newlines', r3.compiled_truth === 'Multi-line\nt ruth value' || r3.compiled_truth === 'Multi-line\ntruth value', r3.compiled_truth);

// 4. Timeline list of objects
const r4 = p.parseGbrainMarkdown('c.md', \`---
subject: Auth
timeline:
  - date: 2026-01-01
    event: chose Supabase
    source: PR#42
  - date: 2026-02-15
    event: added RLS
---
\`);
assert('timeline: parsed 2 entries', r4.timeline.length === 2, r4.timeline.length);
assert('timeline[0].date', r4.timeline[0] && r4.timeline[0].date === '2026-01-01', r4.timeline[0]);
assert('timeline[1].event', r4.timeline[1] && r4.timeline[1].event === 'added RLS', r4.timeline[1]);

// 5. toIngestPayloads — primary + timeline entries
const payloads = p.toIngestPayloads('foo/bar', 'topics/auth.md', r4);
assert('ingest: 2 payloads (primary body + 2 timeline, but r4 had no body/compiled_truth so only timeline)',
  payloads.length === 2, payloads.length);
assert('ingest[0].source_id uses timeline suffix',
  payloads[0].source_id.includes('#timeline:0'), payloads[0].source_id);
assert('ingest: all source_type=gbrain',
  payloads.every(x => x.source_type === 'gbrain'), payloads.map(x=>x.source_type));

// 6. Primary + timeline (full case)
const r6 = p.parseGbrainMarkdown('auth.md', \`---
subject: Auth
compiled_truth: Uses Supabase Auth
timeline:
  - date: 2026-01-01
    event: chose Supabase
---
\`);
const p6 = p.toIngestPayloads('r', 'auth.md', r6);
assert('full case: 2 payloads (primary + 1 timeline)', p6.length === 2, p6.length);
assert('full case: primary content has subject + truth', p6[0].content.includes('Auth:') && p6[0].content.includes('Supabase Auth'), p6[0].content);
assert('full case: primary source_id is base', !p6[0].source_id.includes('#timeline'), p6[0].source_id);

// 7. Tags
const r7 = p.parseGbrainMarkdown('t.md', \`---
tags: [db, infra]
---
\`);
assert('tags list: parsed', r7.tags.length === 2 && r7.tags.includes('db'), r7.tags);

console.log('');
console.log('PASS:', pass, 'FAIL:', fail);
process.exit(fail === 0 ? 0 : 1);
"
