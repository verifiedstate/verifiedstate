/**
 * Shared Fixture type used across all benchmark categories.
 */
export interface Fixture {
  /** Unique identifier for this fixture (e.g. 'temp-001'). */
  id: string;

  /** Human-readable description of what this fixture tests. */
  description: string;

  /** Which of the five evaluation categories this fixture belongs to. */
  category: 'temporal' | 'conflict' | 'multihop' | 'abstention' | 'provenance';

  /** Facts to store before running the query. */
  setup: Array<{
    content: string;
    timestamp: Date;
    source?: string;
    confidence?: number;
  }>;

  /** The query to execute after setup. */
  query: {
    question: string;
    type?: string;
    factId?: string;
  };

  /** Expected properties of the answer for scoring. */
  expected: {
    contains?: string;
    abstained?: boolean;
    has_conflict?: boolean;
    source_cited?: boolean;
  };

  /** The specific scoring sub-dimension (e.g. 'temporal_current'). */
  score_dimension: string;
}

export { temporalFixtures } from './temporal.js';
export { conflictFixtures } from './conflict.js';
export { multihopFixtures } from './multihop.js';
export { abstentionFixtures } from './abstention.js';
export { provenanceFixtures } from './provenance.js';
