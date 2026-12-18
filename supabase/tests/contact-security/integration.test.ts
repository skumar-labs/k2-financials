// Integration tests: the real `contact` edge function (app.ts) + real SQL migration,
// running against a disposable local Postgres 17 + PostgREST (see docker-compose.yml).
// Covers atomicity under concurrency, RLS / direct-access attempts and data safety.

import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1';
import { configureFunctionEnv, type Gateway, startGateway } from './local-gateway.ts';
import { contactRequest, randomIp, REST_URL, signJwt, unique, validBody } from './helpers.ts';

let gateway: Gateway;
let handleRequest: (request: Request) => Promise<Response>;

async function setup(): Promise<void> {
  if (gateway) return;
  gateway = await startGateway(0);
  configureFunctionEnv(gateway);
  handleRequest = (await import('../../functions/contact/app.ts')).handleRequest;
  // Wait for PostgREST to be ready.
  for (let i = 0; i < 60; i++) {
    try {
      const response = await fetch(`${REST_URL}/`, { headers: { Authorization: `Bearer ${gateway.serviceKey}` } });
      await response.body?.cancel();
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('PostgREST did not start');
}

const send = (body: unknown, options?: Parameters<typeof contactRequest>[1]) => handleRequest(contactRequest(body, options));

async function rest(path: string, role: 'service' | 'anon' | 'authenticated', init: RequestInit = {}): Promise<Response> {
  const token = role === 'service' ? gateway.serviceKey : role === 'anon' ? gateway.anonKey : await signJwt('authenticated');
  return fetch(`${REST_URL}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...init.headers },
  });
}

async function rows(table: string, filter: string): Promise<Record<string, unknown>[]> {
  const response = await rest(`/${table}?${filter}`, 'service');
  assertEquals(response.status, 200, await response.clone().text());
  return await response.json();
}

const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test({ name: 'end-to-end: valid submission stored via contact_submit, emails recorded, accepted logged', ...opts, fn: async () => {
  await setup();
  const body = validBody({ message: 'Integration hello <b>bold</b>' });
  const response = await send(body);
  assertEquals(response.status, 200, await response.clone().text());
  const stored = await rows('contact_submissions', `email_normalized=eq.${String(body.email).toLowerCase()}`);
  assertEquals(stored.length, 1);
  assertEquals(stored[0].message, 'Integration hello <b>bold</b>');
  assertEquals(stored[0].idempotency_key, body.idempotencyKey);
  assertEquals(stored[0].notify_sent, true);
  assertEquals(stored[0].autoreply_sent, true);
  const mails = gateway.state.emails.filter((mail) => mail.replyTo === body.email || mail.to.includes(String(body.email)));
  assertEquals(mails.length, 2);
  assert(mails.every((mail) => !mail.html.includes('<b>bold</b>')));
}});

Deno.test({ name: 'concurrency: 10 simultaneous valid submissions from one IP -> exactly 3 accepted', ...opts, fn: async () => {
  await setup();
  const ip = randomIp();
  const responses = await Promise.all(Array.from({ length: 10 }, () => send(validBody(), { ip })));
  const statuses = responses.map((response) => response.status).sort();
  assertEquals(statuses.filter((status) => status === 200).length, 3, statuses.join(','));
  assertEquals(statuses.filter((status) => status === 429).length, 7, statuses.join(','));
  for (const response of responses.filter((r) => r.status === 429)) {
    const retry = Number(response.headers.get('Retry-After'));
    assert(retry >= 1 && retry <= 600, `retry ${retry}`);
  }
}});

Deno.test({ name: 'concurrency: identical enquiry sent 6 times at once -> 1 row, 1 notification', ...opts, fn: async () => {
  await setup();
  const base = validBody();
  const emailsBefore = gateway.state.emails.length;
  const responses = await Promise.all(
    Array.from({ length: 6 }, () =>
      send({ ...base, turnstileToken: `pass-${unique('t')}`, idempotencyKey: crypto.randomUUID() }, { ip: randomIp() })
    ),
  );
  const statuses = responses.map((response) => response.status);
  assertEquals(statuses.filter((status) => status === 200).length, 1, statuses.join(','));
  assertEquals(statuses.filter((status) => status === 409).length, 5, statuses.join(','));
  assertEquals((await rows('contact_submissions', `email_normalized=eq.${String(base.email).toLowerCase()}`)).length, 1);
  assertEquals(gateway.state.emails.length - emailsBefore, 2); // one notification + one auto-reply
}});

Deno.test({ name: 'concurrency: same idempotency key retried 5 times at once -> 1 row, others replay', ...opts, fn: async () => {
  await setup();
  const base = validBody();
  const responses = await Promise.all(
    Array.from({ length: 5 }, () => send({ ...base, turnstileToken: `pass-${unique('t')}` }, { ip: randomIp() })),
  );
  const bodies = await Promise.all(responses.map((response) => response.json()));
  assert(responses.every((response) => response.status === 200 || response.status === 409));
  assertEquals(bodies.filter((body) => body.ok && !body.duplicate).length, 1);
  assertEquals((await rows('contact_submissions', `idempotency_key=eq.${base.idempotencyKey}`)).length, 1);
}});

Deno.test({ name: 'concurrency: the same Turnstile token used in parallel is accepted at most once', ...opts, fn: async () => {
  await setup();
  const token = `pass-${unique('shared')}`;
  const responses = await Promise.all(Array.from({ length: 5 }, () => send(validBody({ turnstileToken: token }), { ip: randomIp() })));
  const statuses = responses.map((response) => response.status);
  assertEquals(statuses.filter((status) => status === 200).length, 1, statuses.join(','));
  assertEquals(statuses.filter((status) => status === 403).length, 4, statuses.join(','));
}});

Deno.test({ name: 'attempt limit persists in Postgres: 11th request (all invalid) is 429', ...opts, fn: async () => {
  await setup();
  const ip = randomIp();
  for (let i = 0; i < 10; i++) assertEquals((await send({ type: 'contact', name: 'x' }, { ip })).status, 400);
  const limited = await send(validBody(), { ip });
  assertEquals(limited.status, 429);
  assert(Number(limited.headers.get('Retry-After')) > 0);
}});

Deno.test({ name: 'Turnstile outage and Brevo outage behave safely end to end', ...opts, fn: async () => {
  await setup();
  gateway.state.turnstileMode = 'down';
  const down = await send(validBody());
  gateway.state.turnstileMode = 'normal';
  assertEquals(down.status, 503);

  gateway.state.brevoMode = 'down';
  const body = validBody();
  const saved = await send(body);
  gateway.state.brevoMode = 'ok';
  assertEquals(saved.status, 200);
  const [row] = await rows('contact_submissions', `email_normalized=eq.${String(body.email).toLowerCase()}`);
  assertEquals(row.notify_sent, false);
  assertEquals(row.email_error, 'notify:brevo_http_503; autoreply:brevo_http_503');
}});

Deno.test({ name: 'sql functions: rate check retry-after and 24h window are computed in the database', ...opts, fn: async () => {
  await setup();
  const key = unique('k');
  const call = async () => {
    const response = await rest('/rpc/contact_rate_check', 'service', {
      method: 'POST',
      body: JSON.stringify({ p_bucket: 'test', p_key_hash: key, p_limits: [{ max: 2, window_seconds: 86400 }], p_record: true }),
    });
    assertEquals(response.status, 200, await response.clone().text());
    return (await response.json())[0];
  };
  assertEquals((await call()).allowed, true);
  assertEquals((await call()).allowed, true);
  const third = await call();
  assertEquals(third.allowed, false);
  assert(third.retry_after_seconds > 86000 && third.retry_after_seconds <= 86400);
}});

// ---------------------------------------------------------------- direct access attempts
const PROTECTED_TABLES = ['contact_submissions', 'contact_rate_events', 'contact_turnstile_tokens', 'contact_security_events'];

for (const role of ['anon', 'authenticated'] as const) {
  Deno.test({ name: `direct access as ${role}: cannot read, insert, update or delete protected tables`, ...opts, fn: async () => {
    await setup();
    for (const table of PROTECTED_TABLES) {
      const read = await rest(`/${table}?select=*`, role);
      assert(read.status === 401 || read.status === 403, `${role} read ${table}: ${read.status}`);
      await read.body?.cancel();

      const insert = await rest(`/${table}`, role, { method: 'POST', body: JSON.stringify({}) });
      assert(insert.status === 401 || insert.status === 403, `${role} insert ${table}: ${insert.status}`);
      await insert.body?.cancel();
    }
    const spoof = await rest('/contact_submissions', role, {
      method: 'POST',
      body: JSON.stringify({ name: 'Bot', email: 'bot@example.com', message: 'spam bypassing the form' }),
    });
    assert(spoof.status === 401 || spoof.status === 403);
    await spoof.body?.cancel();

    const update = await rest('/contact_submissions?id=eq.00000000-0000-4000-8000-000000000001', role, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'spam' }),
    });
    assert(update.status === 401 || update.status === 403, `${role} update ${update.status}`);
    await update.body?.cancel();

    const remove = await rest('/contact_submissions?id=eq.00000000-0000-4000-8000-000000000001', role, { method: 'DELETE' });
    assert(remove.status === 401 || remove.status === 403, `${role} delete ${remove.status}`);
    await remove.body?.cancel();
  }});

  Deno.test({ name: `direct access as ${role}: cannot call the security RPCs to bypass the form`, ...opts, fn: async () => {
    await setup();
    const calls: Array<[string, Record<string, unknown>]> = [
      ['contact_submit', {
        p_ip_hash: 'x', p_accepted_limits: [{ max: 100, window_seconds: 1 }], p_dedupe_window_seconds: 60, p_idempotency_key: null,
        p_dedupe_hash: 'h', p_email_normalized: 'bot@example.com', p_name: 'Bot', p_email: 'bot@example.com', p_phone: '',
        p_service: '', p_message: 'spam', p_source_page: '/', p_user_agent: 'bot',
      }],
      ['contact_rate_check', { p_bucket: 'contact:attempt', p_key_hash: 'x', p_limits: [{ max: 1, window_seconds: 60 }], p_record: true }],
      ['contact_consume_turnstile_token', { p_token_hash: 'x' }],
      ['contact_security_cleanup', { p_log_retention_days: 1, p_rate_retention_hours: 25 }],
    ];
    for (const [fn, args] of calls) {
      const response = await rest(`/rpc/${fn}`, role, { method: 'POST', body: JSON.stringify(args) });
      assert(response.status === 401 || response.status === 403 || response.status === 404, `${role} rpc ${fn}: ${response.status}`);
      await response.body?.cancel();
    }
    assertEquals((await rows('contact_submissions', 'email=eq.bot@example.com')).length, 0);
  }});
}

Deno.test({ name: 'existing customer enquiry is untouched by the migration and the tests', ...opts, fn: async () => {
  await setup();
  const [row] = await rows('contact_submissions', 'id=eq.00000000-0000-4000-8000-000000000001');
  assertEquals(row.name, 'Existing Customer');
  assertEquals(row.email, 'existing.customer@example.com');
  assertEquals(row.status, 'contacted');
  assertEquals(row.message, 'Pre-existing enquiry that must not change. It is 5,000 chars max under the old rules.');
  assertEquals(row.email_normalized, null);
  assertEquals(row.dedupe_hash, null);
  assertEquals(row.idempotency_key, null);
}});

Deno.test({ name: 'security log contains no personal data, message text or tokens', ...opts, fn: async () => {
  await setup();
  const body = validBody({ message: 'PII-CANARY-MESSAGE', turnstileToken: `pass-${unique('canary')}` });
  await send(body);
  await send({ ...body, turnstileToken: 'fail-canary-token' });
  const events = await rows('contact_security_events', 'select=*&order=id.desc&limit=200');
  const dump = JSON.stringify(events);
  for (const needle of [String(body.email), 'PII-CANARY-MESSAGE', String(body.turnstileToken), 'fail-canary-token', 'Jane Doe']) {
    assertFalse(dump.includes(needle), `log leaked ${needle}`);
  }
  assert(events.some((event) => event.event_type === 'accepted'));
  assert(events.every((event) => typeof event.ip_hash === 'string' && String(event.ip_hash).length === 64));
}});

Deno.test({ name: 'cleanup removes only expired security data and never enquiries', ...opts, fn: async () => {
  await setup();
  const old = new Date(Date.now() - 200 * 24 * 3600 * 1000).toISOString();
  const marker = unique('old');
  for (const [table, row] of [
    ['contact_security_events', { event_type: 'rejected', reason: marker, created_at: old }],
    ['contact_rate_events', { bucket: 'cleanup-test', key_hash: marker, created_at: old }],
    ['contact_turnstile_tokens', { token_hash: marker, created_at: old }],
  ] as const) {
    const response = await rest(`/${table}`, 'service', { method: 'POST', body: JSON.stringify(row) });
    assertEquals(response.status, 201, await response.clone().text());
    await response.body?.cancel();
  }
  const enquiriesBefore = (await rows('contact_submissions', 'select=id')).length;
  const cleanup = await rest('/rpc/contact_security_cleanup', 'service', {
    method: 'POST',
    body: JSON.stringify({ p_log_retention_days: 90, p_rate_retention_hours: 48 }),
  });
  assertEquals(cleanup.status, 200, await cleanup.clone().text());
  const result = await cleanup.json();
  assert(result.security_events >= 1 && result.rate_events >= 1 && result.turnstile_tokens >= 1, JSON.stringify(result));
  assertEquals((await rows('contact_security_events', `reason=eq.${marker}`)).length, 0);
  assertEquals((await rows('contact_submissions', 'select=id')).length, enquiriesBefore);
  const tooShort = await rest('/rpc/contact_security_cleanup', 'service', {
    method: 'POST',
    body: JSON.stringify({ p_log_retention_days: 0, p_rate_retention_hours: 1 }),
  });
  assert(tooShort.status >= 400);
  await tooShort.body?.cancel();
}});

Deno.test({ name: 'non-contact request types still use their original path', ...opts, fn: async () => {
  await setup();
  // Newsletter keeps the legacy honeypot field name and is not affected by the contact pipeline.
  const response = await handleRequest(
    contactRequest({ type: 'newsletter', email: `${unique('n')}@example.com`, company: 'bot', sourcePage: '/' }),
  );
  assertEquals(response.status, 200);
  assertEquals(await response.json(), { ok: true });
}});

Deno.test({ name: 'teardown', ...opts, fn: async () => {
  await gateway?.close();
}});
