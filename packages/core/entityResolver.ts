/**
 * Entity Resolver — TypeScript wrapper around the DB resolve_entity function.
 * Provides case-insensitive canonical key resolution with create-on-miss.
 */

import { createServiceClient } from './supabase';

export type EntityType = 'concept' | 'project' | 'person' | 'decision' | 'artifact_kind';

export interface ResolvedEntity {
  entity_id: string;
  canonical_key: string;
}

/**
 * Resolve a single entity key to a stable UUID.
 * Creates the entity if it doesn't exist; updates last_seen_at if it does.
 * Key is stored lowercase for case-insensitive matching.
 */
export async function resolveEntity(
  supabase: ReturnType<typeof createServiceClient>,
  key: string,
  entityType: EntityType = 'concept',
  namespaceId?: string,
  metadata: Record<string, unknown> = {}
): Promise<string | null> {
  const { data, error } = await supabase.rpc('resolve_entity', {
    p_key: key,
    p_type: entityType,
    p_namespace_id: namespaceId ?? null,
    p_metadata: metadata,
  });

  if (error) {
    console.error('Entity resolve error:', error.message);
    return null;
  }

  return data as string;
}

/**
 * Resolve multiple entity keys in a single DB call.
 */
export async function resolveEntities(
  supabase: ReturnType<typeof createServiceClient>,
  keys: string[],
  entityType: EntityType = 'concept',
  namespaceId?: string
): Promise<ResolvedEntity[]> {
  if (keys.length === 0) return [];

  const { data, error } = await supabase.rpc('resolve_entities', {
    p_keys: keys,
    p_type: entityType,
    p_namespace_id: namespaceId ?? null,
  });

  if (error) {
    console.error('Batch entity resolve error:', error.message);
    return [];
  }

  return (data ?? []) as ResolvedEntity[];
}

/**
 * Look up an entity by canonical key without creating it.
 */
export async function lookupEntity(
  supabase: ReturnType<typeof createServiceClient>,
  key: string
): Promise<ResolvedEntity | null> {
  const canonical = key.toLowerCase().trim();

  const { data, error } = await supabase
    .from('entities')
    .select('entity_id, canonical_key')
    .eq('canonical_key', canonical)
    .maybeSingle();

  if (error || !data) return null;
  return data as ResolvedEntity;
}
