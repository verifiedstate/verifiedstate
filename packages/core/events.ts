import type { SupabaseClient } from '@supabase/supabase-js';
import { classifyEventType } from './eventTypeClassifier';

export type EventType = 'created' | 'updated' | 'deleted' | 'observed' | 'inferred' | 'imported' | 'synced';

export interface EventInput {
  entity_id: string;
  event_type: EventType;
  source: string;
  writer_id: string;
  namespace_id: string;
  before_state?: Record<string, unknown> | null;
  after_state?: Record<string, unknown> | null;
  causal_parent_event_id?: string | null;
  policy_context?: Record<string, unknown> | null;
}

/**
 * Insert an event row. Best-effort: logs errors but never throws.
 * Use inside ctx.waitUntil() for non-blocking writes.
 *
 * When classifyEvents is true (EVENT_TYPE_CLASSIFICATION_ENABLED flag),
 * the event_type_classified column is populated via rule-based classification.
 */
export async function logEvent(
  supabase: SupabaseClient,
  event: EventInput,
  options?: { classifyEvents?: boolean },
): Promise<string | null> {
  try {
    const row: Record<string, unknown> = {
      entity_id: event.entity_id,
      event_type: event.event_type,
      source: event.source,
      writer_id: event.writer_id,
      namespace_id: event.namespace_id,
      before_state: event.before_state ?? null,
      after_state: event.after_state ?? null,
      causal_parent_event_id: event.causal_parent_event_id ?? null,
      policy_context: event.policy_context ?? null,
    };

    // Foundational Lock #4: classify event type when flag is enabled
    if (options?.classifyEvents) {
      row.event_type_classified = classifyEventType({
        event_type: event.event_type,
        source: event.source,
        after_state: event.after_state as Record<string, unknown> | null,
      });
    }

    const { data, error } = await supabase
      .from('events')
      .insert(row)
      .select('id')
      .single();

    if (error) {
      console.error('[events] logEvent insert failed', { error: error.message, entity_id: event.entity_id });
      return null;
    }
    return data?.id ?? null;
  } catch (e) {
    console.error('[events] logEvent exception', { err: e instanceof Error ? e.message : String(e) });
    return null;
  }
}
