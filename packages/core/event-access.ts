/**
 * Event access control integration layer.
 * Wraps event read/write paths with capability token validation and encryption.
 *
 * Usage:
 * - Write path: call `writeEncryptedEvent()` instead of direct insert when
 *   `required_capabilities` is provided.
 * - Read path: call `readEventWithAccessControl()` which validates tokens
 *   and decrypts payloads as needed.
 *
 * Feature flag: ACCESS_CONTROL_ENABLED (default false).
 * When false, all functions pass through transparently.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  validateCapabilityToken,
  encryptEventPayload,
  decryptEventPayload,
  extractCapabilityToken,
  type EncryptedEventPayload,
  type TokenValidationResult,
} from './access-control';

// ── Types ────────────────────────────────────────────────────────────────────

export interface EventRow {
  id: string;
  entity_id: string;
  event_type: string;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  causal_parent_event_id: string | null;
  source: string;
  writer_id: string;
  namespace_id: string;
  timestamp: string;
  policy_context: Record<string, unknown> | null;
  encrypted_payload: string | null;
  encryption_key_id: string | null;
  required_capabilities: Array<{ event_type: string }> | null;
}

export interface WriteEncryptedEventInput {
  entity_id: string;
  event_type: string;
  source: string;
  writer_id: string;
  namespace_id: string;
  before_state?: Record<string, unknown> | null;
  after_state?: Record<string, unknown> | null;
  causal_parent_event_id?: string | null;
  policy_context?: Record<string, unknown> | null;
  /** When provided, the event payload is encrypted and these capabilities are required to read */
  required_capabilities?: Array<{ event_type: string }>;
}

export interface AccessControlConfig {
  enabled: boolean;
  /** Base64-encoded namespace secret for HKDF key derivation */
  namespaceSecret?: Uint8Array;
  /** Key version identifier for rotation tracking */
  keyId?: string;
}

// ── Write Path ───────────────────────────────────────────────────────────────

/**
 * Write an event with optional encryption.
 * When `required_capabilities` is provided and access control is enabled,
 * the before_state and after_state are encrypted into encrypted_payload.
 */
export async function writeEncryptedEvent(
  supabase: SupabaseClient,
  event: WriteEncryptedEventInput,
  config: AccessControlConfig,
): Promise<{ id: string | null; encrypted: boolean }> {
  const shouldEncrypt =
    config.enabled &&
    event.required_capabilities &&
    event.required_capabilities.length > 0 &&
    config.namespaceSecret &&
    config.keyId;

  // Generate event ID upfront (needed for HKDF info)
  const eventId = crypto.randomUUID();

  let insertRow: Record<string, unknown>;

  if (shouldEncrypt) {
    // Encrypt the state payload
    const statePayload = JSON.stringify({
      before_state: event.before_state ?? null,
      after_state: event.after_state ?? null,
    });

    const encrypted = await encryptEventPayload(
      statePayload,
      config.namespaceSecret!,
      eventId,
      config.keyId!,
    );

    // Store encrypted payload, null out plaintext state fields
    insertRow = {
      id: eventId,
      entity_id: event.entity_id,
      event_type: event.event_type,
      source: event.source,
      writer_id: event.writer_id,
      namespace_id: event.namespace_id,
      before_state: null,
      after_state: null,
      causal_parent_event_id: event.causal_parent_event_id ?? null,
      policy_context: event.policy_context ?? null,
      encrypted_payload: JSON.stringify(encrypted),
      encryption_key_id: config.keyId,
      required_capabilities: event.required_capabilities,
    };
  } else {
    // Unencrypted write (backward compatible)
    insertRow = {
      id: eventId,
      entity_id: event.entity_id,
      event_type: event.event_type,
      source: event.source,
      writer_id: event.writer_id,
      namespace_id: event.namespace_id,
      before_state: event.before_state ?? null,
      after_state: event.after_state ?? null,
      causal_parent_event_id: event.causal_parent_event_id ?? null,
      policy_context: event.policy_context ?? null,
      encrypted_payload: null,
      encryption_key_id: null,
      required_capabilities: null,
    };
  }

  try {
    const { data, error } = await supabase
      .from('events')
      .insert(insertRow)
      .select('id')
      .single();

    if (error) {
      console.error('[event-access] write failed', { error: error.message, entity_id: event.entity_id });
      return { id: null, encrypted: !!shouldEncrypt };
    }
    return { id: data?.id ?? eventId, encrypted: !!shouldEncrypt };
  } catch (e) {
    console.error('[event-access] write exception', { err: e instanceof Error ? e.message : String(e) });
    return { id: null, encrypted: !!shouldEncrypt };
  }
}

// ── Read Path ────────────────────────────────────────────────────────────────

export interface ReadEventResult {
  /** The event with decrypted state (if authorized) */
  event: EventRow | null;
  /** Whether this event requires a capability token */
  requires_capability: boolean;
  /** Whether the provided token was valid */
  authorized: boolean;
  /** Error reason if not authorized */
  error?: string;
}

/**
 * Read a single event with access control.
 * If the event is encrypted and access control is enabled:
 * 1. Validate the capability token
 * 2. Decrypt the payload if authorized
 * 3. Return 403-equivalent if not authorized
 *
 * If access control is disabled or event is unencrypted, returns as-is.
 */
export async function readEventWithAccessControl(
  event: EventRow,
  capabilityToken: string | null,
  config: AccessControlConfig,
): Promise<ReadEventResult> {
  // Unencrypted event — always return as-is
  if (!event.encrypted_payload) {
    return { event, requires_capability: false, authorized: true };
  }

  // Encrypted event but access control disabled — return metadata only (no plaintext)
  if (!config.enabled) {
    return { event, requires_capability: false, authorized: true };
  }

  // Encrypted event, access control enabled — token required
  if (!capabilityToken) {
    return {
      event: redactEvent(event),
      requires_capability: true,
      authorized: false,
      error: 'capability_required',
    };
  }

  // Determine the required event type from required_capabilities
  const requiredTypes = event.required_capabilities ?? [];
  const eventTypeForCheck = requiredTypes.length > 0
    ? requiredTypes[0]!.event_type
    : event.event_type;

  // Validate the token
  const validation = await validateCapabilityToken(
    capabilityToken,
    event.namespace_id,
    eventTypeForCheck,
  );

  if (!validation.valid) {
    return {
      event: redactEvent(event),
      requires_capability: true,
      authorized: false,
      error: validation.error,
    };
  }

  // Token valid — decrypt
  if (!config.namespaceSecret) {
    return {
      event: redactEvent(event),
      requires_capability: true,
      authorized: false,
      error: 'server_missing_decryption_key',
    };
  }

  try {
    const encrypted: EncryptedEventPayload = JSON.parse(event.encrypted_payload);
    const plaintext = await decryptEventPayload(encrypted, config.namespaceSecret, event.id);
    const state = JSON.parse(plaintext) as {
      before_state: Record<string, unknown> | null;
      after_state: Record<string, unknown> | null;
    };

    // Return event with decrypted state
    return {
      event: {
        ...event,
        before_state: state.before_state,
        after_state: state.after_state,
        // Clear encrypted_payload from response — caller got the plaintext
        encrypted_payload: null,
      },
      requires_capability: true,
      authorized: true,
    };
  } catch (e) {
    console.error('[event-access] decrypt failed', { event_id: event.id, err: e instanceof Error ? e.message : String(e) });
    return {
      event: redactEvent(event),
      requires_capability: true,
      authorized: false,
      error: 'decryption_failed',
    };
  }
}

/**
 * Process a batch of events for a projection worker.
 * Returns readable events, skips unreadable ones (never crashes).
 *
 * @param events - array of event rows from the database
 * @param capabilityToken - the projection worker's capability token
 * @param config - access control configuration
 * @returns object with readable events and skip count
 */
export async function filterEventsForProjection(
  events: EventRow[],
  capabilityToken: string | null,
  config: AccessControlConfig,
): Promise<{ readable: EventRow[]; skipped: number }> {
  const readable: EventRow[] = [];
  let skipped = 0;

  for (const event of events) {
    try {
      const result = await readEventWithAccessControl(event, capabilityToken, config);
      if (result.authorized && result.event) {
        readable.push(result.event);
      } else {
        skipped++;
      }
    } catch {
      // Never crash on individual event failures
      skipped++;
    }
  }

  return { readable, skipped };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Return a redacted version of an encrypted event (metadata only, no payload).
 */
function redactEvent(event: EventRow): EventRow {
  return {
    ...event,
    before_state: null,
    after_state: null,
    encrypted_payload: '[REDACTED]',
  };
}
