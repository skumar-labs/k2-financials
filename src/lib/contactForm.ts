import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';

// Client for the hardened contact endpoint. All security checks happen server-side;
// this file only shapes the request and turns responses into friendly messages.

export const CONTACT_MESSAGE_MAX = 2000;
export const CONTACT_HONEYPOT_FIELD = 'contact_reference';

export type ContactPayload = {
  name: string;
  email: string;
  phone: string;
  service: string;
  message: string;
  honeypot: string;
  sourcePage: string;
  turnstileToken: string;
  idempotencyKey: string;
};

export type ContactResult =
  | { ok: true; duplicate: boolean }
  | { ok: false; kind: 'rate_limited' | 'verification' | 'invalid' | 'duplicate' | 'network' | 'server'; message: string; fields?: string[] };

const FALLBACK = 'Something went wrong. Please call 437-374-7679 or try again.';

function waitText(seconds: number): string {
  if (seconds < 90) return 'a minute';
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 90) return `about ${minutes} minutes`;
  return `about ${Math.ceil(minutes / 60)} hours`;
}

export async function sendContactForm(payload: ContactPayload): Promise<ContactResult> {
  const { data, error } = await supabase.functions.invoke('contact', {
    body: {
      type: 'contact',
      name: payload.name,
      email: payload.email,
      phone: payload.phone,
      service: payload.service,
      message: payload.message,
      [CONTACT_HONEYPOT_FIELD]: payload.honeypot,
      sourcePage: payload.sourcePage,
      turnstileToken: payload.turnstileToken,
      idempotencyKey: payload.idempotencyKey,
    },
  });

  if (!error) {
    const body = (data ?? {}) as { ok?: boolean; duplicate?: boolean };
    return body.ok ? { ok: true, duplicate: body.duplicate === true } : { ok: false, kind: 'server', message: FALLBACK };
  }

  if (error instanceof FunctionsFetchError) {
    return { ok: false, kind: 'network', message: 'We could not reach the server. Check your connection and try again, or call 437-374-7679.' };
  }
  if (!(error instanceof FunctionsHttpError)) return { ok: false, kind: 'server', message: FALLBACK };

  const response = error.context as Response;
  let body: { code?: string; error?: string; fields?: string[]; retryAfterSeconds?: number } = {};
  try {
    body = await response.json();
  } catch {
    // Non-JSON error body: fall through to the status-based message.
  }
  const status = response.status;

  if (status === 429) {
    const header = Number(response.headers.get('Retry-After'));
    const seconds = Number.isFinite(header) && header > 0 ? header : body.retryAfterSeconds ?? 600;
    return {
      ok: false,
      kind: 'rate_limited',
      message: `You’ve sent a few messages in a short time. Please try again in ${waitText(seconds)}, or call 437-374-7679 if it’s urgent.`,
    };
  }
  if (body.code === 'duplicate' || status === 409) {
    return { ok: false, kind: 'duplicate', message: body.error ?? 'We already received this message. Sudhir will be in touch shortly.' };
  }
  if (body.code === 'verification_failed' || body.code === 'verification_unavailable') {
    return { ok: false, kind: 'verification', message: body.error ?? 'We could not verify that you are human. Please try again.' };
  }
  if (status === 400 || status === 413 || status === 415) {
    return { ok: false, kind: 'invalid', message: body.error ?? 'Please check your details and try again.', fields: body.fields };
  }
  return { ok: false, kind: 'server', message: FALLBACK };
}

/** Same content -> same key, so a retry after a lost response is recognised server-side. */
export function contactFingerprint(fields: Pick<ContactPayload, 'name' | 'email' | 'phone' | 'service' | 'message'>): string {
  return JSON.stringify([fields.name, fields.email.toLowerCase(), fields.phone, fields.service, fields.message]);
}

export function newIdempotencyKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // Fallback for very old browsers: RFC 4122 v4 from getRandomValues.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
