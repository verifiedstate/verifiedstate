/**
 * MemorySystemAdapter — the interface every memory system must implement
 * to be evaluated by the agent-memory-eval benchmark suite.
 */
export interface MemorySystemAdapter {
  /** Human-readable name of the memory system under test. */
  name: string;

  /** Semver version string. */
  version: string;

  /**
   * Store a piece of content with an associated timestamp.
   * Returns an opaque identifier for the stored fact.
   */
  store(params: {
    content: string;
    timestamp: Date;
    source?: string;
    confidence?: number;
  }): Promise<{ id: string }>;

  /**
   * Ask a natural-language question and receive ranked answers.
   * If the system cannot answer, it should set `abstained: true`.
   */
  query(params: {
    question: string;
    limit?: number;
  }): Promise<{
    answers: Array<{ content: string; confidence: number; source?: string }>;
    abstained: boolean;
    abstention_reason?: string;
  }>;

  /**
   * Ask a question as-of a specific point in time.
   * The system should return answers that were valid at that timestamp.
   */
  queryAt(params: {
    question: string;
    timestamp: Date;
  }): Promise<{
    answers: Array<{ content: string; confidence: number }>;
    abstained: boolean;
  }>;

  /**
   * Check whether a stored fact has conflicting assertions.
   */
  getConflicts(factId: string): Promise<{
    has_conflict: boolean;
    conflicting_facts?: string[];
  }>;

  /**
   * Reset the adapter state between test runs.
   * For append-only systems this may be a no-op.
   */
  reset(): Promise<void>;
}
