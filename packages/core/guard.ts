/**
 * Per-IP rate limiting (CF-Connecting-IP key) via Workers Rate Limit binding,
 * plus Bearer token auth accepting BOTH per-user API keys (vs_live_...) from
 * the api_keys table AND the master env.API_KEY as an admin fallback.
 *
 * Non-breaking: per-user keys win when present and valid; master key is an
 * admin fallback that is logged. If no Supabase credentials are configured
 * on the worker's env, we fall back to master-only behavior (pre-1.4 mode).
 */

import { createServiceClient } from './supabase';

export interface GuardEnv {
  API_KEY: string;
  RATE_LIMITER: RateLimit;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

export type AuthType = 'user' | 'master';

export interface AuthContext {
  authType: AuthType;
  userId?: string;
  email?: string;
  namespaceId?: string | null;
  apiKeyId?: string;
  apiKey?: string;
  tier?: string;
}

function getConnectingIp(request: Request): string {
  const raw =
    request.headers.get('CF-Connecting-IP')?.trim() ||
    request.headers.get('Cf-Connecting-Ip')?.trim() ||
    '';
  return raw || 'unknown';
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) {
    out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return out === 0;
}

function extractBearerToken(authHeader: string | null): string {
  if (!authHeader) return '';
  const prefix = 'Bearer ';
  if (!authHeader.startsWith(prefix)) return '';
  return authHeader.slice(prefix.length).trim();
}

function isMasterKey(token: string, masterKey: string): boolean {
  if (!masterKey || !token) return false;
  return timingSafeEqualString(token, masterKey);
}

async function lookupUserKey(
  token: string,
  env: GuardEnv
): Promise<AuthContext | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  if (!token) return null;
  try {
    const supabase = createServiceClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
    const { data, error } = await supabase
      .from('api_keys')
      .select('id, email, api_key, tier, namespace_id')
      .eq('api_key', token)
      .eq('is_active', true)
      .maybeSingle();
    if (error || !data) return null;
    return {
      authType: 'user',
      email: data.email,
      apiKeyId: data.id,
      apiKey: data.api_key,
      namespaceId: data.namespace_id ?? null,
      tier: data.tier ?? 'free',
    };
  } catch {
    return null;
  }
}

/**
 * Resolve the full auth context for a request. Per-user key wins when present.
 * Master key is logged as an admin fallback. Returns null if neither matches.
 */
export async function resolveAuthContext(
  request: Request,
  env: GuardEnv
): Promise<AuthContext | null> {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return null;

  // Per-user key wins — look it up first.
  const userCtx = await lookupUserKey(token, env);
  if (userCtx) return userCtx;

  // Fallback to master key (admin).
  if (isMasterKey(token, env.API_KEY)) {
    // Log master-key usage for auditability.
    console.log(JSON.stringify({
      level: 'info',
      msg: 'master_key_used',
      path: new URL(request.url).pathname,
      ip: getConnectingIp(request),
      ts: new Date().toISOString(),
    }));
    return { authType: 'master' };
  }
  return null;
}

/**
 * Convenience helper for workers that want user context AFTER the guard passes.
 * Returns null if no valid auth (should not happen if enforceGuards passed).
 */
export async function getAuthContext(
  request: Request,
  env: GuardEnv
): Promise<AuthContext | null> {
  return resolveAuthContext(request, env);
}

const JSON_HDR = { 'Content-Type': 'application/json; charset=utf-8' };

function jsonErr(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HDR });
}

/**
 * @param rateLimitKeyPrefix disambiguates counters per worker when sharing a namespace_id
 * @returns Response to return early, or null if the request may proceed
 */
export async function enforceGuards(
  request: Request,
  env: GuardEnv,
  rateLimitKeyPrefix: string
): Promise<Response | null> {
  if (!env.API_KEY) {
    return jsonErr({ error: 'Server misconfiguration' }, 500);
  }

  const ip = getConnectingIp(request);
  const { success } = await env.RATE_LIMITER.limit({ key: `${rateLimitKeyPrefix}:${ip}` });
  if (!success) {
    return jsonErr({ error: 'Rate limit exceeded', retry_after: 60 }, 429);
  }

  const auth = await resolveAuthContext(request, env);
  if (!auth) {
    return jsonErr({ error: 'Unauthorized' }, 401);
  }

  return null;
}
