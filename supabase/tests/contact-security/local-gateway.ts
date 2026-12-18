// A tiny local stand-in for the Supabase API gateway, for tests and browser E2E only.
//   /rest/v1/*              -> proxied to PostgREST (like Supabase's Kong)
//   /functions/v1/contact   -> the real contact edge function (supabase/functions/contact/app.ts)
//   /stub/brevo/v3/smtp/email   -> records emails instead of sending them
//   /stub/turnstile/siteverify  -> deterministic Siteverify stand-in
//   /__test/*               -> inspection / reset endpoints for the tests
// It never contacts the production project and never delivers real email.

import { REST_URL, signJwt } from './helpers.ts';

export interface RecordedEmail {
  to: string[];
  replyTo?: string;
  subject: string;
  html: string;
  text?: string;
}

export interface GatewayState {
  emails: RecordedEmail[];
  brevoMode: 'ok' | 'fail' | 'down';
  turnstileMode: 'normal' | 'down' | 'slow';
  siteverifyCalls: number;
  redeemed: Set<string>;
}

export interface Gateway {
  url: string;
  state: GatewayState;
  serviceKey: string;
  anonKey: string;
  close(): Promise<void>;
}

/**
 * Stub rules for tokens (used when TURNSTILE_VERIFY_URL points here):
 *   "pass-*" or Cloudflare's dummy token -> success (once; reuse -> timeout-or-duplicate)
 *   "fail-*"                              -> invalid-input-response
 *   anything else                         -> invalid-input-response
 */
async function siteverify(request: Request, state: GatewayState): Promise<Response> {
  state.siteverifyCalls += 1;
  if (state.turnstileMode === 'down') return new Response('upstream error', { status: 502 });
  if (state.turnstileMode === 'slow') await new Promise((resolve) => setTimeout(resolve, 3000));
  const form = new URLSearchParams(await request.text());
  const secret = form.get('secret') ?? '';
  const token = form.get('response') ?? '';
  if (!secret) return Response.json({ success: false, 'error-codes': ['missing-input-secret'] });
  if (!token.startsWith('pass-') && token !== 'XXXX.DUMMY.TOKEN.XXXX') {
    return Response.json({ success: false, 'error-codes': ['invalid-input-response'] });
  }
  if (state.redeemed.has(token)) return Response.json({ success: false, 'error-codes': ['timeout-or-duplicate'] });
  state.redeemed.add(token);
  return Response.json({ success: true, hostname: 'k2financials.com', action: 'contact', challenge_ts: new Date().toISOString() });
}

async function brevo(request: Request, state: GatewayState): Promise<Response> {
  if (state.brevoMode === 'down') return new Response('unavailable', { status: 503 });
  const payload = await request.json();
  if (state.brevoMode === 'fail') return Response.json({ code: 'unauthorized' }, { status: 401 });
  state.emails.push({
    to: (payload.to ?? []).map((entry: { email: string }) => entry.email),
    replyTo: payload.replyTo?.email,
    subject: payload.subject,
    html: payload.htmlContent,
    text: payload.textContent,
  });
  return Response.json({ messageId: crypto.randomUUID() }, { status: 201 });
}

export async function startGateway(port = 0): Promise<Gateway> {
  const state: GatewayState = { emails: [], brevoMode: 'ok', turnstileMode: 'normal', siteverifyCalls: 0, redeemed: new Set() };
  const serviceKey = await signJwt('service_role');
  const anonKey = await signJwt('anon');
  let handleRequest: ((request: Request) => Promise<Response>) | null = null;

  const server = Deno.serve({ port, hostname: '0.0.0.0', onListen: () => {} }, async (request) => {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path.startsWith('/rest/v1/')) {
      const target = `${REST_URL}${path.slice('/rest/v1'.length)}${url.search}`;
      const headers = new Headers(request.headers);
      headers.delete('host');
      const response = await fetch(target, {
        method: request.method,
        headers,
        body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer(),
      });
      return new Response(response.body, { status: response.status, headers: response.headers });
    }

    if (path === '/functions/v1/contact') {
      handleRequest ??= (await import('../../functions/contact/app.ts')).handleRequest;
      return handleRequest(request);
    }

    if (path === '/stub/turnstile/siteverify') return siteverify(request, state);
    if (path === '/stub/brevo/v3/smtp/email') return brevo(request, state);

    if (path === '/__test/emails') return Response.json(state.emails);
    if (path === '/__test/reset' && request.method === 'POST') {
      state.emails = [];
      state.redeemed.clear();
      // Cloudflare's test site key always yields the same dummy token; forget it between E2E steps.
      await fetch(`${REST_URL}/contact_turnstile_tokens?token_hash=not.is.null`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey },
      });
      await fetch(`${REST_URL}/contact_rate_events?id=gt.0`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey },
      });
      return Response.json({ ok: true });
    }
    return new Response('not found', { status: 404 });
  });

  const address = server.addr as Deno.NetAddr;
  const url = `http://localhost:${address.port}`;
  return { url, state, serviceKey, anonKey, close: () => server.shutdown() };
}

/** Points the real edge function at this gateway, the way Supabase injects its env. */
export function configureFunctionEnv(gateway: Gateway, extra: Record<string, string> = {}): void {
  const env: Record<string, string> = {
    SUPABASE_URL: gateway.url,
    SUPABASE_SERVICE_ROLE_KEY: gateway.serviceKey,
    IP_SALT: 'local-test-salt',
    ALLOWED_ORIGINS: 'https://k2financials.com,https://www.k2financials.com',
    TURNSTILE_SECRET_KEY: 'test-secret',
    TURNSTILE_VERIFY_URL: `${gateway.url}/stub/turnstile/siteverify`,
    TURNSTILE_TIMEOUT_MS: '1500',
    BREVO_API_KEY: 'test-brevo-key',
    BREVO_API_URL: `${gateway.url}/stub/brevo`,
    SENDER_EMAIL: 'no-reply@k2financials.com',
    SENDER_NAME: 'K2 Financials',
    NOTIFY_TO_EMAIL: 'owner@k2financials.test',
    ...extra,
  };
  for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
}

if (import.meta.main) {
  // Browser E2E mode: real Cloudflare Siteverify with Cloudflare's always-pass TEST secret,
  // emails recorded locally, local origins allowed.
  const port = Number(Deno.env.get('GATEWAY_PORT') ?? '54321');
  const gateway = await startGateway(port);
  configureFunctionEnv(gateway, {
    SUPABASE_URL: `http://localhost:${port}`,
    TURNSTILE_SECRET_KEY: Deno.env.get('TURNSTILE_SECRET_KEY') ?? '1x0000000000000000000000000000000AA',
    TURNSTILE_VERIFY_URL: Deno.env.get('TURNSTILE_VERIFY_URL') ?? 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    TURNSTILE_TIMEOUT_MS: '5000',
    // Cloudflare's test secret reports hostname example.com; real keys report the page's host.
    TURNSTILE_EXPECTED_HOSTNAMES: Deno.env.get('TURNSTILE_EXPECTED_HOSTNAMES') ?? 'example.com,localhost,127.0.0.1',
    CONTACT_ALLOW_LOCAL_ORIGINS: 'true',
  });
  console.log(JSON.stringify({ gateway: gateway.url, anonKey: gateway.anonKey }));
}
