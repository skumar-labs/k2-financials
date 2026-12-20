// The contact-form security pipeline. Framework-free: takes a Request, returns a Response.
//
// Order of checks (cheapest and most abuse-resistant first):
//   1. method + origin             -> 405 / 403
//   2. configuration sanity         -> 503 (fail closed)
//   3. per-IP attempt limit         -> 429 + Retry-After   (counts every request)
//   4. bounded body read + JSON     -> 413 / 400
//   5. honeypot                     -> silently dropped (200, nothing stored or sent)
//   6. strict field validation      -> 400
//   7. Turnstile: single use + Siteverify -> 400 / 403 / 503
//   8. atomic DB accept: replay / duplicate / accepted-rate-limit / insert
//   9. notification emails, only for newly created rows -> status recorded on the row

import type { ContactSecurityConfig } from './config.ts';
import { escapeHtml, headerSafe, type Mailer } from './email.ts';
import { checkOrigin, clientIp, hashIp, readBodyLimited } from './request.ts';
import type { ContactStore, SecurityEvent } from './store.ts';
import { verifyTurnstile } from './turnstile.ts';
import { type ContactFields, dedupeMaterial, normalizeEmail, sha256Hex, validateContactPayload } from './validation.ts';

export interface ContactTemplates {
  /** Email to the site owner. Values in `fields` are raw: templates MUST escape them. */
  notification(fields: ContactFields, meta: { receivedAt: string }): { subject: string; html: string; text: string };
  /** Optional acknowledgement to the visitor. */
  autoReply?(fields: ContactFields): { subject: string; html: string; text: string };
}

export interface ContactHandlerDeps {
  config: ContactSecurityConfig;
  store: ContactStore;
  mailer: Mailer;
  /** Owner inbox for notifications. Empty = notifications disabled (recorded as an email error). */
  notifyTo: string;
  templates?: ContactTemplates;
  fetchImpl?: typeof fetch;
  random?: () => number;
  logger?: (line: Record<string, unknown>) => void;
}

/** Visitor-facing messages. Deliberately generic: they never reveal which check failed internally. */
export const MESSAGES = {
  invalidRequest: 'Invalid request.',
  invalidFields: 'Please check the highlighted fields and try again.',
  tooLarge: 'Your message is too long. Please shorten it and try again.',
  verification: 'We could not verify that you are human. Please complete the verification and try again.',
  verificationUnavailable: 'Verification is temporarily unavailable. Please try again in a few minutes or call us.',
  rateLimited: 'You have sent several messages recently. Please wait a little before trying again.',
  duplicate: 'We already received this message. Sudhir will be in touch shortly.',
  unavailable: 'Something went wrong on our side. Please try again later or call us.',
  forbidden: 'Not allowed.',
} as const;

export const defaultTemplates: ContactTemplates = {
  notification(fields, meta) {
    const rows: Array<[string, string]> = [
      ['Name', fields.name],
      ['Email', fields.email],
      ['Phone', fields.phone || '—'],
      ['Service', fields.service || '—'],
      ['Page', fields.sourcePage || '—'],
      ['Received', meta.receivedAt],
    ];
    const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;"><h2>New website enquiry</h2><table>${rows
      .map(([label, value]) => `<tr><td><strong>${escapeHtml(label)}</strong></td><td>${escapeHtml(value)}</td></tr>`)
      .join('')}</table><h3>Message</h3><p style="white-space:pre-wrap;">${escapeHtml(fields.message)}</p></div>`;
    const text = `${rows.map(([label, value]) => `${label}: ${value}`).join('\n')}\n\nMessage:\n${fields.message}`;
    return { subject: `New enquiry: ${fields.service || 'General'} – ${fields.name}`, html, text };
  },
};

interface JsonBody {
  ok: boolean;
  code?: string;
  error?: string;
  fields?: string[];
  duplicate?: boolean;
  retryAfterSeconds?: number;
}

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
    'Access-Control-Expose-Headers': 'Retry-After',
    'Access-Control-Max-Age': '600',
    ...(origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}),
  };
}

function respond(origin: string | null, status: number, body: JsonBody, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  });
}

function rateLimited(origin: string | null, retryAfterSeconds: number): Response {
  const seconds = Math.max(1, Math.ceil(retryAfterSeconds));
  return respond(
    origin,
    429,
    { ok: false, code: 'rate_limited', error: MESSAGES.rateLimited, retryAfterSeconds: seconds },
    { 'Retry-After': String(seconds) },
  );
}

/** CORS preflight for the contact endpoint. */
export function handleContactPreflight(request: Request, config: ContactSecurityConfig): Response {
  const decision = checkOrigin(request, config.allowedOrigins, config.allowLocalOrigins, true);
  return new Response(null, { status: 204, headers: corsHeaders(decision.allowed ? decision.origin : null) });
}

export async function handleContactRequest(request: Request, deps: ContactHandlerDeps): Promise<Response> {
  const { config, store } = deps;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const random = deps.random ?? Math.random;
  const logger = deps.logger ?? ((line) => console.log(JSON.stringify(line)));
  let ipHash: string | null = null;

  const log = async (event: Omit<SecurityEvent, 'form' | 'ipHash'>): Promise<void> => {
    const full: SecurityEvent = { form: config.formName, ipHash, ...event };
    logger({ level: event.eventType === 'accepted' ? 'info' : 'warn', scope: 'contact-security', ...full });
    try {
      await store.logEvent(full);
    } catch {
      logger({ level: 'error', scope: 'contact-security', eventType: 'log_write_failed' });
    }
  };

  // 1. Method and origin ---------------------------------------------------------
  const originDecision = checkOrigin(request, config.allowedOrigins, config.allowLocalOrigins, config.allowMissingOrigin);
  const origin = originDecision.allowed ? originDecision.origin : null;
  if (request.method !== 'POST') return respond(origin, 405, { ok: false, code: 'method_not_allowed', error: MESSAGES.invalidRequest }, { Allow: 'POST, OPTIONS' });

  const { ip, source: ipSource } = clientIp(request, config.trustedIpHeaders);

  // 2. Configuration sanity: fail closed rather than run without protection -------
  if (!config.ipSalt) {
    await log({ eventType: 'backend_error', reason: 'ip_salt_missing' });
    return respond(origin, 503, { ok: false, code: 'unavailable', error: MESSAGES.unavailable });
  }
  ipHash = await hashIp(ip, config.ipSalt);

  if (!originDecision.allowed) {
    await log({ eventType: 'origin_rejected', reason: 'origin_not_allowed' });
    return respond(null, 403, { ok: false, code: 'forbidden', error: MESSAGES.forbidden });
  }

  // 3. Attempt limit: counts every request, successful or not ---------------------
  try {
    const attempt = await store.rateCheck(`${config.formName}:attempt`, ipHash, config.attemptLimits);
    if (!attempt.allowed) {
      await log({ eventType: 'rate_limited', reason: 'attempt_limit', metadata: { retry_after: attempt.retryAfterSeconds } });
      return rateLimited(origin, attempt.retryAfterSeconds);
    }
  } catch {
    await log({ eventType: 'backend_error', reason: 'rate_check_failed' });
    return respond(origin, 503, { ok: false, code: 'unavailable', error: MESSAGES.unavailable });
  }

  // 4. Bounded body ---------------------------------------------------------------
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    await log({ eventType: 'rejected', reason: 'bad_content_type' });
    return respond(origin, 415, { ok: false, code: 'invalid_request', error: MESSAGES.invalidRequest });
  }
  const body = await readBodyLimited(request, config.maxPayloadBytes);
  if (!body.ok) {
    if (body.reason === 'too_large') {
      await log({ eventType: 'payload_too_large', reason: 'body_over_limit', metadata: { limit: config.maxPayloadBytes } });
      return respond(origin, 413, { ok: false, code: 'payload_too_large', error: MESSAGES.tooLarge });
    }
    await log({ eventType: 'rejected', reason: 'unreadable_body' });
    return respond(origin, 400, { ok: false, code: 'invalid_request', error: MESSAGES.invalidRequest });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body.text);
  } catch {
    await log({ eventType: 'rejected', reason: 'invalid_json' });
    return respond(origin, 400, { ok: false, code: 'invalid_request', error: MESSAGES.invalidRequest });
  }

  const validation = validateContactPayload(parsed, config.fields, config.honeypotField);

  // 5. Honeypot (checked before reporting field errors so bots learn nothing) ------
  if (validation.ok && validation.value.honeypotFilled) {
    await log({ eventType: 'honeypot', reason: 'honeypot_filled' });
    return respond(origin, 200, { ok: true });
  }
  if (!validation.ok && typeof parsed === 'object' && parsed !== null) {
    const hp = (parsed as Record<string, unknown>)[config.honeypotField];
    if (typeof hp === 'string' && hp.trim() !== '') {
      await log({ eventType: 'honeypot', reason: 'honeypot_filled' });
      return respond(origin, 200, { ok: true });
    }
  }

  // 6. Validation -------------------------------------------------------------------
  if (!validation.ok) {
    await log({ eventType: 'validation_failed', reason: validation.code, metadata: { fields: validation.fields.join(',').slice(0, 120) } });
    if (validation.code === 'invalid_fields' && validation.fields.includes('message')) {
      const raw = (parsed as Record<string, unknown>).message;
      if (typeof raw === 'string' && raw.trim().length > config.fields.message.maxLength) {
        return respond(origin, 400, { ok: false, code: 'invalid_fields', error: MESSAGES.tooLarge, fields: validation.fields });
      }
    }
    return respond(origin, 400, {
      ok: false,
      code: validation.code,
      error: validation.code === 'invalid_fields' ? MESSAGES.invalidFields : MESSAGES.invalidRequest,
      ...(validation.code === 'invalid_fields' ? { fields: validation.fields } : {}),
    });
  }
  const { fields, turnstileToken, idempotencyKey } = validation.value;

  // 7. Turnstile --------------------------------------------------------------------
  if (config.turnstile.required) {
    if (!turnstileToken) {
      await log({ eventType: 'turnstile_failed', reason: 'missing_token' });
      return respond(origin, 400, { ok: false, code: 'verification_failed', error: MESSAGES.verification });
    }
    if (!config.turnstile.secretKey) {
      await log({ eventType: 'turnstile_unavailable', reason: 'secret_not_configured' });
      return respond(origin, 503, { ok: false, code: 'verification_unavailable', error: MESSAGES.verificationUnavailable });
    }
    // Burn the token locally first so a replayed token never reaches Cloudflare or the DB insert.
    try {
      const fresh = await store.consumeToken(await sha256Hex(`turnstile:${turnstileToken}`));
      if (!fresh) {
        await log({ eventType: 'token_reused', reason: 'token_seen_before' });
        return respond(origin, 403, { ok: false, code: 'verification_failed', error: MESSAGES.verification });
      }
    } catch {
      await log({ eventType: 'backend_error', reason: 'token_store_failed' });
      return respond(origin, 503, { ok: false, code: 'unavailable', error: MESSAGES.unavailable });
    }
    const verdict = await verifyTurnstile(turnstileToken, ip, config.turnstile, fetchImpl, idempotencyKey ?? undefined);
    if (!verdict.ok) {
      if (verdict.kind === 'unavailable') {
        await log({ eventType: 'turnstile_unavailable', reason: verdict.reason });
        return respond(origin, 503, { ok: false, code: 'verification_unavailable', error: MESSAGES.verificationUnavailable });
      }
      await log({ eventType: 'turnstile_failed', reason: verdict.codes.join(',').slice(0, 120) });
      return respond(origin, 403, { ok: false, code: 'verification_failed', error: MESSAGES.verification });
    }
  }

  // 8. Atomic accept ----------------------------------------------------------------
  const emailNormalized = normalizeEmail(fields.email);
  const userAgent = headerSafe(request.headers.get('user-agent') ?? '', 300);
  let result;
  try {
    result = await store.submit({
      ipHash,
      acceptedLimits: config.acceptedLimits,
      dedupeWindowSeconds: config.dedupeWindowSeconds,
      idempotencyKey,
      dedupeHash: await sha256Hex(dedupeMaterial(fields)),
      emailNormalized,
      name: fields.name,
      email: fields.email,
      phone: fields.phone,
      service: fields.service,
      message: fields.message,
      sourcePage: fields.sourcePage,
      userAgent,
    });
  } catch {
    await log({ eventType: 'backend_error', reason: 'submit_failed' });
    return respond(origin, 503, { ok: false, code: 'unavailable', error: MESSAGES.unavailable });
  }

  if (result.outcome === 'rate_limited') {
    await log({ eventType: 'rate_limited', reason: 'accepted_limit', metadata: { retry_after: result.retryAfterSeconds } });
    return rateLimited(origin, result.retryAfterSeconds);
  }
  if (result.outcome === 'replay') {
    // Same idempotency key as an already stored submission: report success, send nothing.
    await log({ eventType: 'replay', reason: 'idempotency_key_reused' });
    return respond(origin, 200, { ok: true, duplicate: true });
  }
  if (result.outcome === 'duplicate') {
    await log({ eventType: 'duplicate', reason: 'same_content_within_window' });
    return respond(origin, 409, { ok: false, code: 'duplicate', error: MESSAGES.duplicate, duplicate: true });
  }

  // 9. Emails: only for a newly created row, so retries never send twice ------------
  const submissionId = result.submissionId as string;
  const templates = deps.templates ?? defaultTemplates;
  const receivedAt = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const errors: string[] = [];
  let notifySent = false;
  let autoreplySent = false;

  if (deps.notifyTo) {
    const message = templates.notification(fields, { receivedAt });
    const sent = await deps.mailer.send({
      to: [{ email: deps.notifyTo }],
      replyTo: { email: fields.email, name: fields.name },
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
    notifySent = sent.ok;
    if (!sent.ok) errors.push(`notify:${sent.error ?? 'failed'}`);
  } else {
    errors.push('notify:not_configured');
  }

  if (config.sendAutoReply && templates.autoReply) {
    const message = templates.autoReply(fields);
    const sent = await deps.mailer.send({
      to: [{ email: fields.email, name: fields.name }],
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
    autoreplySent = sent.ok;
    if (!sent.ok) errors.push(`autoreply:${sent.error ?? 'failed'}`);
  }

  const emailError = errors.length ? errors.join('; ').slice(0, 300) : null;
  try {
    await store.updateEmailStatus(submissionId, { notifySent, autoreplySent, emailError });
  } catch {
    logger({ level: 'error', scope: 'contact-security', eventType: 'email_status_update_failed' });
  }
  if (emailError) await log({ eventType: 'email_failed', reason: emailError.slice(0, 200) });
  await log({ eventType: 'accepted', metadata: { ip_source: ipSource, notify_sent: notifySent } });

  if (random() < config.cleanupProbability) {
    store.cleanup(config.logRetentionDays, config.rateRetentionHours).catch(() => {
      logger({ level: 'error', scope: 'contact-security', eventType: 'cleanup_failed' });
    });
  }

  // The enquiry is stored either way; email problems are visible to the owner in the DB/log.
  return respond(origin, 200, { ok: true });
}
