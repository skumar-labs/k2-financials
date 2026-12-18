// Server-side validation and normalisation of contact form payloads.
// Never trust the browser: every rule here is enforced regardless of the frontend.

import type { FieldRule, FieldRules } from './config.ts';

export interface ContactFields {
  name: string;
  email: string;
  phone: string;
  service: string;
  message: string;
  sourcePage: string;
}

export interface ParsedContactPayload {
  fields: ContactFields;
  turnstileToken: string;
  idempotencyKey: string | null;
  honeypotFilled: boolean;
}

export type ValidationResult =
  | { ok: true; value: ParsedContactPayload }
  | { ok: false; code: 'invalid_request' | 'unexpected_fields' | 'invalid_fields'; fields: string[] };

const BASE_KEYS = ['type', 'name', 'email', 'phone', 'service', 'message', 'sourcePage', 'turnstileToken', 'idempotencyKey'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Turnstile tokens are opaque; Cloudflare documents a 2048-character maximum.
const TOKEN_RE = /^[\x21-\x7E]{1,2048}$/;
// Practical RFC 5321/5322 subset: no quoted local parts, no IP literals, no whitespace or CR/LF.
const EMAIL_RE =
  /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

// C0/C1 control characters except tab and newline; also bidi overrides and zero-width chars.
// deno-lint-ignore no-control-regex
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const LINE_BREAKS = /[\r\n\u2028\u2029]/;

/** Removes control characters, normalises Unicode and line endings. Keeps \n and \t when multiline. */
export function cleanText(value: string, multiline: boolean): string {
  let text = value.normalize('NFC').replace(/\r\n?/g, '\n').replace(CONTROL_CHARS, '');
  if (!multiline) text = text.replace(/[\n\t\u2028\u2029]+/g, ' ');
  return text.trim();
}

export function isValidEmail(email: string): boolean {
  if (email.length > 254 || LINE_BREAKS.test(email)) return false;
  const at = email.lastIndexOf('@');
  if (at < 1 || at > 64) return false;
  return EMAIL_RE.test(email);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

function checkRule(name: string, value: string, rule: FieldRule, errors: string[]): void {
  if (!value) {
    if (rule.required) errors.push(name);
    return;
  }
  if (value.length > rule.maxLength) return void errors.push(name);
  if (rule.minLength && value.length < rule.minLength) return void errors.push(name);
  if (rule.pattern && !rule.pattern.test(value)) return void errors.push(name);
  if (rule.allowed && !rule.allowed.includes(value)) return void errors.push(name);
}

/**
 * Validates an already-parsed JSON body.
 * - Rejects non-objects, unexpected keys and non-string values.
 * - Cleans and length-checks every field against the configured rules.
 */
export function validateContactPayload(body: unknown, rules: FieldRules, honeypotField: string): ValidationResult {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, code: 'invalid_request', fields: [] };
  }
  const record = body as Record<string, unknown>;
  const allowedKeys = new Set([...BASE_KEYS, honeypotField]);
  const unexpected = Object.keys(record).filter((key) => !allowedKeys.has(key));
  if (unexpected.length) {
    // Only report key names (truncated), never values.
    return { ok: false, code: 'unexpected_fields', fields: unexpected.slice(0, 5).map((key) => key.slice(0, 40)) };
  }

  const wrongType = Object.entries(record)
    .filter(([, value]) => value !== undefined && value !== null && typeof value !== 'string')
    .map(([key]) => key);
  if (wrongType.length) return { ok: false, code: 'invalid_fields', fields: wrongType };

  const str = (key: string): string => (typeof record[key] === 'string' ? (record[key] as string) : '');

  // Reject absurd raw sizes before any normalisation work.
  const oversized = Object.keys(record).filter((key) => str(key).length > 4096);
  if (oversized.length) return { ok: false, code: 'invalid_fields', fields: oversized };

  const honeypotFilled = str(honeypotField).trim() !== '';

  const fields: ContactFields = {
    name: cleanText(str('name'), false).replace(/\s{2,}/g, ' '),
    email: cleanText(str('email'), false),
    phone: cleanText(str('phone'), false),
    service: cleanText(str('service'), false),
    message: cleanText(str('message'), true),
    sourcePage: cleanText(str('sourcePage'), false),
  };

  const errors: string[] = [];
  checkRule('name', fields.name, rules.name, errors);
  checkRule('email', fields.email, rules.email, errors);
  if (fields.email && !errors.includes('email') && !isValidEmail(fields.email)) errors.push('email');
  checkRule('phone', fields.phone, rules.phone, errors);
  if (fields.phone && !errors.includes('phone')) {
    const digits = digitsOnly(fields.phone).length;
    if (digits < 7 || digits > 15) errors.push('phone');
  }
  checkRule('service', fields.service, rules.service, errors);
  checkRule('message', fields.message, rules.message, errors);
  checkRule('sourcePage', fields.sourcePage, rules.sourcePage, errors);

  const turnstileToken = str('turnstileToken').trim();
  if (turnstileToken && !TOKEN_RE.test(turnstileToken)) errors.push('turnstileToken');

  const rawKey = str('idempotencyKey').trim();
  if (rawKey && !UUID_RE.test(rawKey)) errors.push('idempotencyKey');

  if (errors.length) return { ok: false, code: 'invalid_fields', fields: errors };

  return {
    ok: true,
    value: { fields, turnstileToken, idempotencyKey: rawKey ? rawKey.toLowerCase() : null, honeypotFilled },
  };
}

/** Canonical form of a submission used for duplicate detection. */
export function dedupeMaterial(fields: ContactFields): string {
  const squash = (value: string) => value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  return JSON.stringify([
    normalizeEmail(fields.email),
    squash(fields.name),
    digitsOnly(fields.phone),
    squash(fields.service),
    squash(fields.message),
  ]);
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
