// Persistence for the contact-security module. All state lives in Postgres and
// every check that must be atomic runs inside one SQL function (see migration
// 20261218120000_contact_form_security.sql).

import type { RateLimit } from './config.ts';

export type SecurityEventType =
  | 'accepted'
  | 'rejected'
  | 'rate_limited'
  | 'turnstile_failed'
  | 'turnstile_unavailable'
  | 'token_reused'
  | 'duplicate'
  | 'replay'
  | 'honeypot'
  | 'validation_failed'
  | 'payload_too_large'
  | 'origin_rejected'
  | 'email_failed'
  | 'backend_error';

export interface SecurityEvent {
  form: string;
  eventType: SecurityEventType;
  ipHash: string | null;
  /** Short machine-readable reason. Must never contain PII, message text, tokens or secrets. */
  reason?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface RateDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface SubmitInput {
  ipHash: string;
  acceptedLimits: RateLimit[];
  dedupeWindowSeconds: number;
  idempotencyKey: string | null;
  dedupeHash: string;
  emailNormalized: string;
  name: string;
  email: string;
  phone: string;
  service: string;
  message: string;
  sourcePage: string;
  userAgent: string;
}

export interface SubmitResult {
  outcome: 'created' | 'replay' | 'duplicate' | 'rate_limited';
  submissionId: string | null;
  retryAfterSeconds: number;
}

export interface EmailStatus {
  notifySent: boolean;
  autoreplySent: boolean;
  emailError: string | null;
}

export interface ContactStore {
  rateCheck(bucket: string, keyHash: string, limits: RateLimit[]): Promise<RateDecision>;
  consumeToken(tokenHash: string): Promise<boolean>;
  submit(input: SubmitInput): Promise<SubmitResult>;
  updateEmailStatus(submissionId: string, status: EmailStatus): Promise<void>;
  logEvent(event: SecurityEvent): Promise<void>;
  cleanup(logRetentionDays: number, rateRetentionHours: number): Promise<void>;
}

// Minimal structural type for supabase-js / postgrest-js clients.
interface QueryResult {
  data: unknown;
  error: { message?: string; code?: string } | null;
}
interface FilterBuilder extends PromiseLike<QueryResult> {
  eq(column: string, value: unknown): PromiseLike<QueryResult>;
}
export interface PostgrestLike {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<QueryResult>;
  from(table: string): {
    insert(values: Record<string, unknown>): PromiseLike<QueryResult>;
    update(values: Record<string, unknown>): FilterBuilder;
  };
}

export class StoreError extends Error {
  constructor(operation: string, code?: string) {
    super(`contact store: ${operation} failed${code ? ` (${code})` : ''}`);
    this.name = 'StoreError';
  }
}

const limitsJson = (limits: RateLimit[]) => limits.map((limit) => ({ max: limit.max, window_seconds: limit.windowSeconds }));

function firstRow(data: unknown): Record<string, unknown> | null {
  if (Array.isArray(data)) return (data[0] as Record<string, unknown>) ?? null;
  return (data as Record<string, unknown>) ?? null;
}

/** Store backed by Supabase (service-role client) — the production implementation. */
export function createSupabaseStore(client: PostgrestLike): ContactStore {
  return {
    async rateCheck(bucket, keyHash, limits) {
      const { data, error } = await client.rpc('contact_rate_check', {
        p_bucket: bucket,
        p_key_hash: keyHash,
        p_limits: limitsJson(limits),
        p_record: true,
      });
      const row = firstRow(data);
      if (error || !row) throw new StoreError('rate_check', error?.code);
      return { allowed: row.allowed === true, retryAfterSeconds: Number(row.retry_after_seconds) || 0 };
    },

    async consumeToken(tokenHash) {
      const { data, error } = await client.rpc('contact_consume_turnstile_token', { p_token_hash: tokenHash });
      if (error || typeof data !== 'boolean') throw new StoreError('consume_token', error?.code);
      return data;
    },

    async submit(input) {
      const { data, error } = await client.rpc('contact_submit', {
        p_ip_hash: input.ipHash,
        p_accepted_limits: limitsJson(input.acceptedLimits),
        p_dedupe_window_seconds: input.dedupeWindowSeconds,
        p_idempotency_key: input.idempotencyKey,
        p_dedupe_hash: input.dedupeHash,
        p_email_normalized: input.emailNormalized,
        p_name: input.name,
        p_email: input.email,
        p_phone: input.phone,
        p_service: input.service,
        p_message: input.message,
        p_source_page: input.sourcePage,
        p_user_agent: input.userAgent,
      });
      const row = firstRow(data);
      if (error || !row) throw new StoreError('submit', error?.code);
      const outcome = String(row.outcome);
      if (!['created', 'replay', 'duplicate', 'rate_limited'].includes(outcome)) throw new StoreError('submit', 'bad_outcome');
      return {
        outcome: outcome as SubmitResult['outcome'],
        submissionId: row.submission_id ? String(row.submission_id) : null,
        retryAfterSeconds: Number(row.retry_after_seconds) || 0,
      };
    },

    async updateEmailStatus(submissionId, status) {
      const { error } = await client
        .from('contact_submissions')
        .update({ notify_sent: status.notifySent, autoreply_sent: status.autoreplySent, email_error: status.emailError })
        .eq('id', submissionId);
      if (error) throw new StoreError('update_email_status', error.code);
    },

    async logEvent(event) {
      const { error } = await client.from('contact_security_events').insert({
        form: event.form,
        event_type: event.eventType,
        ip_hash: event.ipHash,
        reason: event.reason?.slice(0, 200) ?? null,
        metadata: event.metadata ?? {},
      });
      if (error) throw new StoreError('log_event', error.code);
    },

    async cleanup(logRetentionDays, rateRetentionHours) {
      const { error } = await client.rpc('contact_security_cleanup', {
        p_log_retention_days: logRetentionDays,
        p_rate_retention_hours: rateRetentionHours,
      });
      if (error) throw new StoreError('cleanup', error.code);
    },
  };
}
