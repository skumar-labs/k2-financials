// Shared helpers for the contact-security tests.

import type {
  ContactStore,
  EmailStatus,
  RateDecision,
  RateLimit,
  SecurityEvent,
  SubmitInput,
  SubmitResult,
} from '../../functions/_shared/contact-security/mod.ts';

export const REST_URL = Deno.env.get('REST_URL') ?? 'http://localhost:3000';
export const JWT_SECRET = Deno.env.get('JWT_SECRET') ?? 'local-test-jwt-secret-with-at-least-32-chars';

function b64url(bytes: Uint8Array | string): string {
  const raw = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  let binary = '';
  raw.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** HS256 JWT for PostgREST, like Supabase's anon / service_role keys. */
export async function signJwt(role: string, secret = JWT_SECRET): Promise<string> {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ role, iss: 'contact-security-tests', exp: Math.floor(Date.now() / 1000) + 3600 }));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${payload}`)));
  return `${header}.${payload}.${b64url(signature)}`;
}

let counter = 0;
export function unique(prefix: string): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter}${Math.random().toString(36).slice(2, 6)}`;
}

/** A random, valid-looking public IPv4 address for isolating rate-limit buckets. */
export function randomIp(): string {
  const octet = () => 1 + Math.floor(Math.random() * 250);
  return `${11 + Math.floor(Math.random() * 100)}.${octet()}.${octet()}.${octet()}`;
}

export function validBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    type: 'contact',
    name: 'Jane Doe',
    email: `${unique('jane')}@example.com`,
    phone: '416-555-0199',
    service: 'Investments',
    message: 'Hello, I would like to talk about RRSP options for my family.',
    contact_reference: '',
    sourcePage: '/',
    turnstileToken: `pass-${unique('tok')}`,
    idempotencyKey: crypto.randomUUID(),
    ...overrides,
  };
}

export function contactRequest(
  body: unknown,
  options: { ip?: string; origin?: string | null; headers?: Record<string, string>; url?: string } = {},
): Request {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'cf-connecting-ip': options.ip ?? randomIp(),
    'user-agent': 'contact-security-tests',
    ...options.headers,
  };
  if (options.origin !== null) headers.origin = options.origin ?? 'https://k2financials.com';
  return new Request(options.url ?? 'http://localhost/functions/v1/contact', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------------
// In-memory ContactStore with the same semantics as the SQL functions. Used by the
// fast handler tests; the SQL implementation itself is covered by integration tests.
// ---------------------------------------------------------------------------------
export interface MemoryRow extends SubmitInput {
  id: string;
  createdAt: number;
  notifySent: boolean;
  autoreplySent: boolean;
  emailError: string | null;
}

export class MemoryStore implements ContactStore {
  rateEvents = new Map<string, number[]>();
  tokens = new Set<string>();
  rows: MemoryRow[] = [];
  events: SecurityEvent[] = [];
  fail: Partial<Record<'rate' | 'token' | 'submit' | 'update' | 'log' | 'cleanup', boolean>> = {};
  now = () => Date.now();
  cleanups = 0;

  private check(bucket: string, key: string, limits: RateLimit[], record: boolean): RateDecision {
    const id = `${bucket}|${key}`;
    const list = this.rateEvents.get(id) ?? [];
    let retry = 0;
    for (const limit of limits) {
      const inWindow = list.filter((t) => t > this.now() - limit.windowSeconds * 1000).sort((a, b) => b - a).slice(0, limit.max);
      if (inWindow.length >= limit.max) {
        const oldest = Math.min(...inWindow);
        retry = Math.max(retry, Math.ceil((oldest + limit.windowSeconds * 1000 - this.now()) / 1000));
      }
    }
    if (retry > 0) return { allowed: false, retryAfterSeconds: Math.max(retry, 1) };
    if (record) this.rateEvents.set(id, [...list, this.now()]);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  rateCheck(bucket: string, keyHash: string, limits: RateLimit[]): Promise<RateDecision> {
    if (this.fail.rate) return Promise.reject(new Error('rate down'));
    return Promise.resolve(this.check(bucket, keyHash, limits, true));
  }

  consumeToken(tokenHash: string): Promise<boolean> {
    if (this.fail.token) return Promise.reject(new Error('token down'));
    if (this.tokens.has(tokenHash)) return Promise.resolve(false);
    this.tokens.add(tokenHash);
    return Promise.resolve(true);
  }

  submit(input: SubmitInput): Promise<SubmitResult> {
    if (this.fail.submit) return Promise.reject(new Error('db down'));
    if (input.idempotencyKey) {
      const existing = this.rows.find((row) => row.idempotencyKey === input.idempotencyKey);
      if (existing) return Promise.resolve({ outcome: 'replay', submissionId: existing.id, retryAfterSeconds: 0 });
    }
    const dup = this.rows.find(
      (row) =>
        row.emailNormalized === input.emailNormalized &&
        row.dedupeHash === input.dedupeHash &&
        row.createdAt > this.now() - input.dedupeWindowSeconds * 1000,
    );
    if (dup) return Promise.resolve({ outcome: 'duplicate', submissionId: dup.id, retryAfterSeconds: 0 });
    const decision = this.check('accepted', input.ipHash, input.acceptedLimits, true);
    if (!decision.allowed) return Promise.resolve({ outcome: 'rate_limited', submissionId: null, retryAfterSeconds: decision.retryAfterSeconds });
    const row: MemoryRow = { ...input, id: crypto.randomUUID(), createdAt: this.now(), notifySent: false, autoreplySent: false, emailError: null };
    this.rows.push(row);
    return Promise.resolve({ outcome: 'created', submissionId: row.id, retryAfterSeconds: 0 });
  }

  updateEmailStatus(id: string, status: EmailStatus): Promise<void> {
    if (this.fail.update) return Promise.reject(new Error('update down'));
    const row = this.rows.find((r) => r.id === id);
    if (row) Object.assign(row, status);
    return Promise.resolve();
  }

  logEvent(event: SecurityEvent): Promise<void> {
    if (this.fail.log) return Promise.reject(new Error('log down'));
    this.events.push(event);
    return Promise.resolve();
  }

  cleanup(): Promise<void> {
    this.cleanups += 1;
    return this.fail.cleanup ? Promise.reject(new Error('cleanup down')) : Promise.resolve();
  }

  eventTypes(): string[] {
    return this.events.map((event) => event.eventType);
  }
}
