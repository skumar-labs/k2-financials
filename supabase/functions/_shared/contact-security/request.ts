// Request-level helpers: trusted client IP, origin checks and bounded body reading.

import { sha256Hex } from './validation.ts';

const IPV4_RE = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const IPV6_RE = /^[0-9a-f:.]{2,45}$/i;

function looksLikeIp(value: string): boolean {
  return IPV4_RE.test(value) || (value.includes(':') && IPV6_RE.test(value));
}

/**
 * Returns the client IP from the first trusted header that holds a valid IP.
 * Only headers the hosting edge overwrites should be trusted (on Supabase, which
 * sits behind Cloudflare, that is cf-connecting-ip). X-Forwarded-For is NOT trusted
 * by default because clients can prepend arbitrary values to it.
 * Returns "unknown" when none is present: all such requests share one bucket,
 * which fails safe (they are throttled together) rather than open.
 */
export function clientIp(request: Request, trustedHeaders: string[]): { ip: string; source: string } {
  for (const header of trustedHeaders) {
    const raw = request.headers.get(header);
    if (!raw) continue;
    // For list-style headers take the right-most entry: the one appended by our own proxy.
    const parts = raw.split(',').map((part) => part.trim()).filter(Boolean);
    const candidate = parts[parts.length - 1] ?? '';
    if (looksLikeIp(candidate)) return { ip: candidate.toLowerCase(), source: header };
  }
  return { ip: 'unknown', source: 'none' };
}

export function hashIp(ip: string, salt: string): Promise<string> {
  return sha256Hex(`ip:${salt}:${ip}`);
}

export function isLocalOrigin(origin: string): boolean {
  try {
    const { hostname, protocol } = new URL(origin);
    return (protocol === 'http:' || protocol === 'https:') &&
      (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]');
  } catch {
    return false;
  }
}

export type OriginDecision = { allowed: true; origin: string | null } | { allowed: false };

export function checkOrigin(
  request: Request,
  allowedOrigins: string[],
  allowLocal: boolean,
  allowMissing: boolean,
): OriginDecision {
  const origin = request.headers.get('origin');
  if (!origin) return allowMissing ? { allowed: true, origin: null } : { allowed: false };
  if (allowedOrigins.includes(origin)) return { allowed: true, origin };
  if (allowLocal && isLocalOrigin(origin)) return { allowed: true, origin };
  return { allowed: false };
}

export type BodyResult = { ok: true; text: string } | { ok: false; reason: 'too_large' | 'unreadable' };

/** Reads the body as text, aborting as soon as it exceeds maxBytes. */
export async function readBodyLimited(request: Request, maxBytes: number): Promise<BodyResult> {
  const declared = Number(request.headers.get('content-length') ?? '');
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, reason: 'too_large' };
  if (!request.body) return { ok: true, text: '' };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, reason: 'too_large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
}
