/**
 * Rule-based event type classifier for Foundational Lock #4.
 * Classifies events into semantic categories based on event_type, source, and after_state shape.
 * Target: < 5ms per classification (pure string matching, no I/O).
 *
 * Flag: EVENT_TYPE_CLASSIFICATION_ENABLED (default false).
 * When false, returns null (existing behavior preserved).
 */

export type ClassifiedEventType =
  | 'observed'
  | 'asserted'
  | 'retracted'
  | 'superseded'
  | 'contradicted'
  | 'consolidated'
  | 'proposed'
  | 'validated'
  | 'system'
  | 'other';

export interface EventClassificationInput {
  event_type: string;
  source: string;
  after_state?: Record<string, unknown> | null;
}

/**
 * Classify an event into a semantic category.
 * Pure, synchronous, no I/O. Must complete in < 5ms.
 */
export function classifyEventType(input: EventClassificationInput): ClassifiedEventType {
  const { event_type, source, after_state } = input;
  const et = event_type.toLowerCase();
  const src = source.toLowerCase();

  // ── Retraction ────────────────────────────────────────────────
  if (et === 'deleted' || et === 'retracted') return 'retracted';
  if (src.includes('retract')) return 'retracted';
  if (after_state && (after_state.status === 'retracted' || after_state.retracted === true)) return 'retracted';

  // ── Supersession ──────────────────────────────────────────────
  if (after_state && (after_state.supersedes || after_state.replaces_id || after_state.supersedes_id)) return 'superseded';
  if (et === 'superseded' || et === 'replaced') return 'superseded';

  // ── Contradiction ─────────────────────────────────────────────
  if (et === 'contradicted' || et === 'conflict') return 'contradicted';
  if (after_state && (after_state.contradiction === true || after_state.conflict === true)) return 'contradicted';

  // ── Consolidation ─────────────────────────────────────────────
  if (et === 'consolidated' || et === 'merged' || et === 'compressed') return 'consolidated';
  if (src.includes('compress') || src.includes('consolidat')) return 'consolidated';

  // ── Proposal ──────────────────────────────────────────────────
  if (et === 'proposed' || et === 'proposal') return 'proposed';
  if (after_state && after_state.status === 'proposed') return 'proposed';

  // ── Validation ────────────────────────────────────────────────
  if (et === 'validated' || et === 'verified') return 'validated';
  if (src.includes('verify') || src.includes('validat')) return 'validated';

  // ── System events ─────────────────────────────────────────────
  if (et === 'system' || src === 'system' || src.includes('cron') || src.includes('migration')) return 'system';
  if (src === 'attention_bus' || src === 'steward') return 'system';
  if (et === 'synced' || et === 'imported') return 'system';

  // ── Observation ───────────────────────────────────────────────
  if (et === 'observed') return 'observed';
  if (src.includes('observe') || src.includes('sensor') || src.includes('monitor')) return 'observed';

  // ── Assertion (created/updated with confidence) ───────────────
  if (et === 'created' || et === 'updated' || et === 'asserted' || et === 'inferred') return 'asserted';
  if (after_state && typeof after_state.confidence === 'number') return 'asserted';

  // ── Fallback ──────────────────────────────────────────────────
  return 'other';
}
