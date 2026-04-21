import type { MemorySystemAdapter } from './adapter.js';
import type { Fixture } from './fixtures/index.js';
import {
  temporalFixtures,
  conflictFixtures,
  multihopFixtures,
  abstentionFixtures,
  provenanceFixtures,
} from './fixtures/index.js';

// ── Result types ────────────────────────────────────────────────────

export interface FixtureResult {
  fixture_id: string;
  category: Fixture['category'];
  description: string;
  passed: boolean;
  score: number; // 0.0 – 1.0
  details: string;
  duration_ms: number;
}

export interface CategoryScore {
  category: string;
  passed: number;
  total: number;
  score: number; // 0.0 – 1.0
}

export interface BenchmarkResult {
  adapter_name: string;
  adapter_version: string;
  timestamp: string;
  categories: CategoryScore[];
  composite_score: number; // weighted 0.0 – 1.0
  fixture_results: FixtureResult[];
  duration_ms: number;
}

// ── Category weights ────────────────────────────────────────────────

const CATEGORY_WEIGHTS: Record<string, number> = {
  temporal: 0.25,
  conflict: 0.25,
  multihop: 0.20,
  abstention: 0.20,
  provenance: 0.10,
};

// ── All fixtures grouped ────────────────────────────────────────────

const ALL_FIXTURES: Record<string, Fixture[]> = {
  temporal: temporalFixtures,
  conflict: conflictFixtures,
  multihop: multihopFixtures,
  abstention: abstentionFixtures,
  provenance: provenanceFixtures,
};

// ── Scoring helpers ─────────────────────────────────────────────────

function scoreFixture(
  fixture: Fixture,
  queryResult: {
    answers: Array<{ content: string; confidence: number; source?: string }>;
    abstained: boolean;
    abstention_reason?: string;
  },
  conflictResult?: { has_conflict: boolean; conflicting_facts?: string[] },
): { passed: boolean; score: number; details: string } {
  const checks: string[] = [];
  let totalChecks = 0;
  let passedChecks = 0;

  // Check abstention
  if (fixture.expected.abstained !== undefined) {
    totalChecks++;
    if (queryResult.abstained === fixture.expected.abstained) {
      passedChecks++;
      checks.push(`abstention=${queryResult.abstained} [PASS]`);
    } else {
      checks.push(`expected abstained=${fixture.expected.abstained}, got ${queryResult.abstained} [FAIL]`);
    }
  }

  // Check content containment
  if (fixture.expected.contains !== undefined) {
    totalChecks++;
    const found = queryResult.answers.some((a) =>
      a.content.toLowerCase().includes(fixture.expected.contains!.toLowerCase()),
    );
    if (found) {
      passedChecks++;
      checks.push(`contains "${fixture.expected.contains}" [PASS]`);
    } else {
      const got = queryResult.answers.map((a) => a.content).join(' | ') || '(no answers)';
      checks.push(`expected contains "${fixture.expected.contains}", got: ${got} [FAIL]`);
    }
  }

  // Check conflict detection
  if (fixture.expected.has_conflict !== undefined && conflictResult) {
    totalChecks++;
    if (conflictResult.has_conflict === fixture.expected.has_conflict) {
      passedChecks++;
      checks.push(`has_conflict=${conflictResult.has_conflict} [PASS]`);
    } else {
      checks.push(`expected has_conflict=${fixture.expected.has_conflict}, got ${conflictResult.has_conflict} [FAIL]`);
    }
  }

  // Check source citation
  if (fixture.expected.source_cited !== undefined) {
    totalChecks++;
    const hasCitation = queryResult.answers.some((a) => a.source !== undefined && a.source !== '');
    if (hasCitation === fixture.expected.source_cited) {
      passedChecks++;
      checks.push(`source_cited=${hasCitation} [PASS]`);
    } else {
      checks.push(`expected source_cited=${fixture.expected.source_cited}, got ${hasCitation} [FAIL]`);
    }
  }

  const score = totalChecks > 0 ? passedChecks / totalChecks : 0;
  return {
    passed: passedChecks === totalChecks && totalChecks > 0,
    score,
    details: checks.join('; '),
  };
}

// ── Runner ──────────────────────────────────────────────────────────

export interface RunOptions {
  /** Run only these categories. If empty/undefined, runs all. */
  categories?: Fixture['category'][];
  /** Log progress to console. */
  verbose?: boolean;
}

export async function runBenchmark(
  adapter: MemorySystemAdapter,
  options: RunOptions = {},
): Promise<BenchmarkResult> {
  const startTime = Date.now();
  const fixtureResults: FixtureResult[] = [];

  const categoriesToRun = options.categories?.length
    ? options.categories
    : (Object.keys(ALL_FIXTURES) as Fixture['category'][]);

  for (const category of categoriesToRun) {
    const fixtures = ALL_FIXTURES[category];
    if (!fixtures) continue;

    if (options.verbose) {
      console.log(`\n--- Category: ${category} (${fixtures.length} fixtures) ---`);
    }

    for (const fixture of fixtures) {
      const fixtureStart = Date.now();

      try {
        // Reset adapter state
        await adapter.reset();

        // Setup: store all facts
        const storedIds: string[] = [];
        for (const fact of fixture.setup) {
          const result = await adapter.store(fact);
          storedIds.push(result.id);
        }

        // Execute query
        let queryResult: {
          answers: Array<{ content: string; confidence: number; source?: string }>;
          abstained: boolean;
          abstention_reason?: string;
        };

        if (fixture.query.type === 'point_in_time' && fixture.setup.length > 0) {
          // For point-in-time queries, use the timestamp of the first setup entry
          // (the query should return the state as-of that time)
          const pitResult = await adapter.queryAt({
            question: fixture.query.question,
            timestamp: fixture.setup[0].timestamp,
          });
          queryResult = {
            answers: pitResult.answers.map((a) => ({ ...a, source: undefined })),
            abstained: pitResult.abstained,
          };
        } else if (fixture.query.type === 'after_expiry') {
          // Query at a future date to test expiration
          const futureDate = new Date('2027-06-01T00:00:00Z');
          const pitResult = await adapter.queryAt({
            question: fixture.query.question,
            timestamp: futureDate,
          });
          queryResult = {
            answers: pitResult.answers.map((a) => ({ ...a, source: undefined })),
            abstained: pitResult.abstained,
          };
        } else {
          queryResult = await adapter.query({
            question: fixture.query.question,
          });
        }

        // Check conflicts if needed
        let conflictResult: { has_conflict: boolean; conflicting_facts?: string[] } | undefined;
        if (fixture.expected.has_conflict !== undefined && storedIds.length > 0) {
          conflictResult = await adapter.getConflicts(storedIds[0]);
        }

        // Score
        const { passed, score, details } = scoreFixture(fixture, queryResult, conflictResult);

        fixtureResults.push({
          fixture_id: fixture.id,
          category: fixture.category,
          description: fixture.description,
          passed,
          score,
          details,
          duration_ms: Date.now() - fixtureStart,
        });

        if (options.verbose) {
          const icon = passed ? 'PASS' : 'FAIL';
          console.log(`  [${icon}] ${fixture.id}: ${fixture.description}`);
          if (!passed) console.log(`         ${details}`);
        }
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        fixtureResults.push({
          fixture_id: fixture.id,
          category: fixture.category,
          description: fixture.description,
          passed: false,
          score: 0,
          details: `ERROR: ${errorMessage}`,
          duration_ms: Date.now() - fixtureStart,
        });

        if (options.verbose) {
          console.log(`  [ERROR] ${fixture.id}: ${errorMessage}`);
        }
      }
    }
  }

  // Compute category scores
  const categoryScores: CategoryScore[] = categoriesToRun.map((category) => {
    const results = fixtureResults.filter((r) => r.category === category);
    const passed = results.filter((r) => r.passed).length;
    const total = results.length;
    return {
      category,
      passed,
      total,
      score: total > 0 ? passed / total : 0,
    };
  });

  // Compute weighted composite score
  const composite = categoryScores.reduce((sum, cs) => {
    const weight = CATEGORY_WEIGHTS[cs.category] ?? 0;
    return sum + cs.score * weight;
  }, 0);

  return {
    adapter_name: adapter.name,
    adapter_version: adapter.version,
    timestamp: new Date().toISOString(),
    categories: categoryScores,
    composite_score: Math.round(composite * 1000) / 1000,
    fixture_results: fixtureResults,
    duration_ms: Date.now() - startTime,
  };
}
