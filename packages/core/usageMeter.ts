import { createServiceClient } from './supabase';
import { sendEmail, usageWarningEmail, usageLimitEmail } from './email';

type Operation = 'assertion' | 'verification' | 'query' | 'meter_receipt';

interface UsageResult {
  allowed: boolean;
  reason?: string;
  tier?: string;
  limit?: number;
  headers?: Record<string, string>;
}

interface MeterEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
}

const TIER_LIMITS: Record<string, Record<Operation, number>> = {
  free:   { assertion: 50_000,     verification: 5_000,     query: 50_000,     meter_receipt: 1_000 },
  pro:    { assertion: 1_000_000,  verification: 100_000,   query: 1_000_000,  meter_receipt: 100_000 },
  growth: { assertion: 5_000_000,  verification: 500_000,   query: 5_000_000,  meter_receipt: 500_000 },
};

const COLUMN_MAP: Record<Operation, string> = {
  assertion: 'assertions_used',
  verification: 'verifications_used',
  query: 'queries_used',
  meter_receipt: 'meter_receipts_used',
};

export async function checkAndIncrementUsage(
  authHeader: string | null,
  operation: Operation,
  env: MeterEnv
): Promise<UsageResult> {
  if (!authHeader) return { allowed: true };

  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : authHeader.trim();

  if (!token) return { allowed: true };

  const supabase = createServiceClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

  const { data: row, error } = await supabase
    .from('api_keys')
    .select('id, email, api_key, tier, assertions_used, verifications_used, queries_used, meter_receipts_used, usage_reset_at, warning_sent_at, limit_email_sent_at')
    .eq('api_key', token)
    .eq('is_active', true)
    .maybeSingle();

  // Key not found — skip metering (backward compat)
  if (error || !row) return { allowed: true };

  const now = new Date();
  const resetAt = new Date(row.usage_reset_at);

  // Reset counters if the billing period has passed
  if (now >= resetAt) {
    const newReset = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();
    await supabase
      .from('api_keys')
      .update({
        assertions_used: 0,
        verifications_used: 0,
        queries_used: 0,
        meter_receipts_used: 0,
        usage_reset_at: newReset,
        warning_sent_at: null,
        limit_email_sent_at: null,
      })
      .eq('id', row.id);
    row.assertions_used = 0;
    row.verifications_used = 0;
    row.queries_used = 0;
    row.warning_sent_at = null;
    row.limit_email_sent_at = null;
  }

  const tier = row.tier ?? 'free';
  const limits = TIER_LIMITS[tier];

  // Enterprise or unknown tier with no limits — allow
  if (!limits) return { allowed: true };

  const column = COLUMN_MAP[operation];
  const currentUsage = (row as Record<string, number>)[column] ?? 0;
  const limit = limits[operation];

  const resetEpoch = Math.floor(new Date(row.usage_reset_at).getTime() / 1000);
  const usageHeaders: Record<string, string> = {
    'X-RateLimit-Limit': String(limit),
    'X-RateLimit-Remaining': String(Math.max(0, limit - currentUsage)),
    'X-RateLimit-Reset': String(resetEpoch),
    'X-Usage-Tier': tier,
  };

  if (currentUsage >= limit) {
    // Send limit email once per period
    if (!row.limit_email_sent_at && row.email && env.RESEND_API_KEY) {
      const resetDate = new Date(row.usage_reset_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
      const mail = usageLimitEmail({ email: row.email, apiKey: row.api_key, operation, tier, resetDate });
      sendEmail({ to: row.email, subject: mail.subject, html: mail.html }, env as Required<MeterEnv>).catch(() => {});
      await supabase.from('api_keys').update({ limit_email_sent_at: now.toISOString() }).eq('id', row.id);
    }
    return { allowed: false, reason: 'limit_exceeded', tier, limit, headers: { ...usageHeaders, 'X-RateLimit-Remaining': '0' } };
  }

  // Increment counter
  const newUsage = currentUsage + 1;
  await supabase
    .from('api_keys')
    .update({ [column]: newUsage })
    .eq('id', row.id);

  // Send 80% warning email once per period
  if (newUsage >= limit * 0.8 && !row.warning_sent_at && row.email && env.RESEND_API_KEY) {
    const resetDate = new Date(row.usage_reset_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    const mail = usageWarningEmail({ email: row.email, apiKey: row.api_key, operation, used: newUsage, limit, tier, resetDate });
    sendEmail({ to: row.email, subject: mail.subject, html: mail.html }, env as Required<MeterEnv>).catch(() => {});
    await supabase.from('api_keys').update({ warning_sent_at: now.toISOString() }).eq('id', row.id);
  }

  usageHeaders['X-RateLimit-Remaining'] = String(Math.max(0, limit - newUsage));
  return { allowed: true, headers: usageHeaders };
}
