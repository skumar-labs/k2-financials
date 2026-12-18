// Cloudflare Turnstile server-side verification (Siteverify API).

import type { TurnstileConfig } from './config.ts';

export type TurnstileResult =
  | { ok: true; hostname?: string }
  | { ok: false; kind: 'invalid'; codes: string[] }
  | { ok: false; kind: 'unavailable'; reason: string };

interface SiteverifyResponse {
  success?: boolean;
  'error-codes'?: unknown;
  hostname?: string;
  action?: string;
}

/**
 * Verifies a token with Cloudflare. Fails closed: timeouts, network errors,
 * non-2xx responses and malformed bodies all return kind "unavailable".
 * Cloudflare itself rejects expired (>300 s) and already-redeemed tokens with
 * the "timeout-or-duplicate" error code.
 */
export async function verifyTurnstile(
  token: string,
  remoteIp: string | null,
  config: TurnstileConfig,
  fetchImpl: typeof fetch,
  idempotencyKey?: string,
): Promise<TurnstileResult> {
  if (!config.secretKey) return { ok: false, kind: 'unavailable', reason: 'secret_not_configured' };

  const form = new URLSearchParams();
  form.set('secret', config.secretKey);
  form.set('response', token);
  if (remoteIp && remoteIp !== 'unknown') form.set('remoteip', remoteIp);
  if (idempotencyKey) form.set('idempotency_key', idempotencyKey);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  let payload: SiteverifyResponse;
  try {
    const response = await fetchImpl(config.verifyUrl, {
      method: 'POST',
      body: form,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: controller.signal,
    });
    if (!response.ok) return { ok: false, kind: 'unavailable', reason: `http_${response.status}` };
    payload = await response.json();
  } catch (error) {
    const aborted = error instanceof DOMException && error.name === 'AbortError';
    return { ok: false, kind: 'unavailable', reason: aborted ? 'timeout' : 'network_error' };
  } finally {
    clearTimeout(timer);
  }

  if (typeof payload !== 'object' || payload === null || typeof payload.success !== 'boolean') {
    return { ok: false, kind: 'unavailable', reason: 'malformed_response' };
  }

  const codes = Array.isArray(payload['error-codes'])
    ? payload['error-codes'].filter((code): code is string => typeof code === 'string').slice(0, 5)
    : [];

  if (!payload.success) {
    // internal-error means Cloudflare could not decide: treat as unavailable, still rejected.
    if (codes.includes('internal-error')) return { ok: false, kind: 'unavailable', reason: 'internal-error' };
    return { ok: false, kind: 'invalid', codes: codes.length ? codes : ['unknown'] };
  }

  if (config.expectedHostnames.length && !config.expectedHostnames.includes(payload.hostname ?? '')) {
    return { ok: false, kind: 'invalid', codes: ['hostname-mismatch'] };
  }
  if (config.expectedAction && payload.action !== config.expectedAction) {
    return { ok: false, kind: 'invalid', codes: ['action-mismatch'] };
  }
  return { ok: true, hostname: payload.hostname };
}
