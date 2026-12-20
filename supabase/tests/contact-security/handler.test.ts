// Fast tests of the security pipeline with an in-memory store and stubbed Turnstile/Brevo.
// Covers behaviour; the SQL atomicity and RLS are covered in integration.test.ts.

import { assert, assertEquals, assertFalse, assertMatch, assertStringIncludes } from 'jsr:@std/assert@1';
import {
  type ContactHandlerDeps,
  createBrevoMailer,
  createContactSecurityConfig,
  escapeHtml,
  handleContactRequest,
  headerSafe,
  isValidEmail,
  parseRateLimits,
  validateContactPayload,
  DEFAULT_FIELD_RULES,
} from '../../functions/_shared/contact-security/mod.ts';
import { contactRequest, MemoryStore, randomIp, unique, validBody } from './helpers.ts';

type Mode = 'normal' | 'down' | 'throw' | 'slow' | 'malformed';

interface Harness {
  store: MemoryStore;
  emails: Array<{ to: string[]; subject: string; html: string; text?: string; replyTo?: string }>;
  verifyCalls: number;
  turnstile: Mode;
  brevo: 'ok' | 'fail' | 'throw';
  deps: ContactHandlerDeps;
  send(body: unknown, options?: Parameters<typeof contactRequest>[1]): Promise<Response>;
}

function harness(env: Record<string, string> = {}): Harness {
  const store = new MemoryStore();
  const redeemed = new Set<string>();
  const h: Partial<Harness> = { store, emails: [], verifyCalls: 0, turnstile: 'normal', brevo: 'ok' };

  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes('siteverify')) {
      h.verifyCalls! += 1;
      if (h.turnstile === 'throw') throw new TypeError('network down');
      if (h.turnstile === 'down') return new Response('bad gateway', { status: 502 });
      if (h.turnstile === 'malformed') return new Response('{"nope":1}', { status: 200 });
      if (h.turnstile === 'slow') {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(resolve, 2000);
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(new DOMException('aborted', 'AbortError'));
          });
        });
      }
      const form = new URLSearchParams(String(init?.body ?? ''));
      const token = form.get('response') ?? '';
      if (!token.startsWith('pass-')) return Response.json({ success: false, 'error-codes': ['invalid-input-response'] });
      if (redeemed.has(token)) return Response.json({ success: false, 'error-codes': ['timeout-or-duplicate'] });
      redeemed.add(token);
      return Response.json({ success: true, hostname: 'k2financials.com', action: 'contact' });
    }
    if (url.includes('/v3/smtp/email')) {
      if (h.brevo === 'throw') throw new TypeError('brevo unreachable');
      if (h.brevo === 'fail') return new Response('{"message":"Key not found"}', { status: 401 });
      const payload = JSON.parse(String(init?.body));
      h.emails!.push({
        to: payload.to.map((entry: { email: string }) => entry.email),
        subject: payload.subject,
        html: payload.htmlContent,
        text: payload.textContent,
        replyTo: payload.replyTo?.email,
      });
      return Response.json({ messageId: 'x' }, { status: 201 });
    }
    throw new Error(`unexpected fetch ${url}`);
  };

  const config = createContactSecurityConfig((name) => env[name], {
    allowedOrigins: ['https://k2financials.com'],
    ipSalt: 'test-salt',
    turnstile: { secretKey: 'secret', timeoutMs: 300 },
    fields: { service: { required: false, maxLength: 80, allowed: ['Investments', 'Protection Plans'] } },
    cleanupProbability: 0,
  });

  h.deps = {
    config,
    store,
    mailer: createBrevoMailer({ apiKey: 'k', sender: { email: 'no-reply@k2financials.com', name: 'K2' }, fetchImpl: fakeFetch }),
    notifyTo: 'owner@k2financials.test',
    fetchImpl: fakeFetch,
    logger: () => {},
    templates: {
      notification: (fields) => ({ subject: `New enquiry – ${fields.name}`, html: `<p>${escapeHtml(fields.message)}</p>`, text: fields.message }),
      autoReply: (fields) => ({ subject: 'Thanks', html: `<p>Hi ${escapeHtml(fields.name)}</p>`, text: 'Thanks' }),
    },
  };
  h.send = (body, options) => handleContactRequest(contactRequest(body, options), h.deps!);
  return h as Harness;
}

async function json(response: Response): Promise<Record<string, unknown>> {
  return await response.json();
}

// ---------------------------------------------------------------- valid submission
Deno.test('valid submission is stored once, notifies owner and visitor, logs accepted', async () => {
  const h = harness();
  const body = validBody();
  const response = await h.send(body);
  assertEquals(response.status, 200);
  assertEquals(await json(response), { ok: true });
  assertEquals(h.store.rows.length, 1);
  assertEquals(h.store.rows[0].emailNormalized, String(body.email).toLowerCase());
  assertEquals(h.emails.length, 2);
  assertEquals(h.emails[0].to, ['owner@k2financials.test']);
  assertEquals(h.emails[0].replyTo, body.email);
  assertEquals(h.emails[1].to, [body.email]);
  assert(h.store.rows[0].notifySent && h.store.rows[0].autoreplySent);
  assertEquals(h.store.eventTypes(), ['accepted']);
  assertEquals(response.headers.get('Access-Control-Allow-Origin'), 'https://k2financials.com');
  assertEquals(response.headers.get('Cache-Control'), 'no-store');
});

Deno.test('security log never contains email, message, name or the Turnstile token', async () => {
  const h = harness();
  const body = validBody({ message: 'SECRET-MESSAGE-CONTENT please call me' });
  await h.send(body);
  await h.send({ ...body, turnstileToken: 'fail-xyz' });
  await h.send({ ...body, email: 'bad@@x' });
  const dump = JSON.stringify(h.store.events);
  for (const needle of [String(body.email), 'SECRET-MESSAGE-CONTENT', 'Jane Doe', String(body.turnstileToken), 'fail-xyz', 'bad@@x']) {
    assertFalse(dump.includes(needle), `log leaked ${needle}`);
  }
});

// ---------------------------------------------------------------- Turnstile
Deno.test('missing Turnstile token is rejected (400) and nothing is stored', async () => {
  const h = harness();
  const response = await h.send(validBody({ turnstileToken: '' }));
  assertEquals(response.status, 400);
  assertEquals((await json(response)).code, 'verification_failed');
  assertEquals(h.store.rows.length, 0);
  assertEquals(h.verifyCalls, 0);
  assertEquals(h.store.eventTypes(), ['turnstile_failed']);
});

Deno.test('invalid Turnstile token is rejected (403)', async () => {
  const h = harness();
  const response = await h.send(validBody({ turnstileToken: 'fail-123' }));
  assertEquals(response.status, 403);
  assertEquals(h.store.rows.length, 0);
  assertEquals(h.emails.length, 0);
});

Deno.test('reused Turnstile token is rejected before Siteverify is even called', async () => {
  const h = harness();
  const token = `pass-${unique('t')}`;
  assertEquals((await h.send(validBody({ turnstileToken: token }))).status, 200);
  const second = await h.send(validBody({ turnstileToken: token }));
  assertEquals(second.status, 403);
  assertEquals(h.verifyCalls, 1);
  assertEquals(h.store.rows.length, 1);
  assert(h.store.eventTypes().includes('token_reused'));
});

Deno.test('token Cloudflare reports as expired/duplicate is rejected', async () => {
  const h = harness();
  const token = `pass-${unique('t')}`;
  await h.send(validBody({ turnstileToken: token }));
  h.store.tokens.clear(); // simulate our table being cleaned up: Cloudflare must still refuse it
  const response = await h.send(validBody({ turnstileToken: token }));
  assertEquals(response.status, 403);
  assert(h.store.events.some((event) => event.reason === 'timeout-or-duplicate'));
});

for (const mode of ['down', 'throw', 'slow', 'malformed'] as const) {
  Deno.test(`Turnstile outage (${mode}) fails closed with 503`, async () => {
    const h = harness();
    h.turnstile = mode;
    const response = await h.send(validBody());
    assertEquals(response.status, 503);
    assertEquals((await json(response)).code, 'verification_unavailable');
    assertEquals(h.store.rows.length, 0);
    assert(h.store.eventTypes().includes('turnstile_unavailable'));
  });
}

Deno.test('missing Turnstile secret fails closed with 503', async () => {
  const h = harness({ TURNSTILE_SECRET_KEY: '' });
  const response = await h.send(validBody());
  assertEquals(response.status, 503);
  assertEquals(h.store.rows.length, 0);
});

// ---------------------------------------------------------------- honeypot
Deno.test('populated honeypot is silently dropped: 200, nothing stored, nothing sent', async () => {
  const h = harness();
  const response = await h.send(validBody({ contact_reference: 'http://spam.example' }));
  assertEquals(response.status, 200);
  assertEquals(h.store.rows.length, 0);
  assertEquals(h.emails.length, 0);
  assertEquals(h.verifyCalls, 0);
  assertEquals(h.store.eventTypes(), ['honeypot']);
});

Deno.test('honeypot wins even when other fields are invalid', async () => {
  const h = harness();
  const response = await h.send(validBody({ contact_reference: 'x', email: 'nope' }));
  assertEquals(response.status, 200);
  assertEquals(h.store.eventTypes(), ['honeypot']);
});

// ---------------------------------------------------------------- rate limiting
Deno.test('4th accepted submission from one IP within 10 minutes gets 429 + Retry-After', async () => {
  const h = harness();
  const ip = randomIp();
  for (let i = 0; i < 3; i++) assertEquals((await h.send(validBody(), { ip })).status, 200);
  const limited = await h.send(validBody(), { ip });
  assertEquals(limited.status, 429);
  const retry = Number(limited.headers.get('Retry-After'));
  assert(retry > 0 && retry <= 600, `retry-after ${retry}`);
  assertEquals((await json(limited)).code, 'rate_limited');
  assertEquals(h.store.rows.length, 3);
  assertEquals(limited.headers.get('Access-Control-Expose-Headers'), 'Retry-After');
  // A different IP is unaffected.
  assertEquals((await h.send(validBody(), { ip: randomIp() })).status, 200);
});

Deno.test('daily limit: 11th accepted submission in 24h is limited even after the 10-minute window', async () => {
  const h = harness();
  const ip = randomIp();
  let clock = Date.now();
  h.store.now = () => clock;
  for (let i = 0; i < 10; i++) {
    assertEquals((await h.send(validBody(), { ip })).status, 200, `submission ${i + 1}`);
    if (i % 3 === 2) clock += 11 * 60 * 1000; // step past the 10-minute window
  }
  clock += 11 * 60 * 1000;
  const limited = await h.send(validBody(), { ip });
  assertEquals(limited.status, 429);
  assert(Number(limited.headers.get('Retry-After')) > 600);
});

Deno.test('attempt limit counts failed requests too (11th bad request in 10 minutes -> 429)', async () => {
  const h = harness();
  const ip = randomIp();
  for (let i = 0; i < 10; i++) assertEquals((await h.send({ type: 'contact', email: 'x' }, { ip })).status, 400);
  const limited = await h.send(validBody(), { ip });
  assertEquals(limited.status, 429);
  assertEquals(h.store.rows.length, 0);
});

Deno.test('X-Forwarded-For cannot be used to rotate identities (untrusted by default)', async () => {
  const h = harness();
  const statuses: number[] = [];
  for (let i = 0; i < 4; i++) {
    const request = contactRequest(validBody(), { ip: '', headers: { 'x-forwarded-for': randomIp() } });
    request.headers.delete('cf-connecting-ip');
    statuses.push((await handleContactRequest(request, h.deps)).status);
  }
  assertEquals(statuses, [200, 200, 200, 429]);
});

Deno.test('rate limits are configurable from the environment', async () => {
  const h = harness({ CONTACT_RATE_LIMITS: '1/60' });
  const ip = randomIp();
  assertEquals((await h.send(validBody(), { ip })).status, 200);
  const limited = await h.send(validBody(), { ip });
  assertEquals(limited.status, 429);
  assert(Number(limited.headers.get('Retry-After')) <= 60);
});

// ---------------------------------------------------------------- duplicates / idempotency
Deno.test('identical content from the same email within 30 minutes is a duplicate (409), emailed once', async () => {
  const h = harness();
  const base = validBody();
  assertEquals((await h.send(base)).status, 200);
  // Different case/whitespace, new token, new idempotency key, different IP: still the same enquiry.
  const again = await h.send({
    ...base,
    email: String(base.email).toUpperCase(),
    message: `  ${String(base.message).replace(/ /g, '   ')}  `,
    turnstileToken: `pass-${unique('t')}`,
    idempotencyKey: crypto.randomUUID(),
  }, { ip: randomIp() });
  assertEquals(again.status, 409);
  assertEquals((await json(again)).code, 'duplicate');
  assertEquals(h.store.rows.length, 1);
  assertEquals(h.emails.length, 2);
});

Deno.test('same content after the duplicate window is accepted again', async () => {
  const h = harness();
  let clock = Date.now();
  h.store.now = () => clock;
  const base = validBody();
  assertEquals((await h.send(base)).status, 200);
  clock += 31 * 60 * 1000;
  assertEquals((await h.send({ ...base, turnstileToken: `pass-${unique('t')}`, idempotencyKey: crypto.randomUUID() })).status, 200);
  assertEquals(h.store.rows.length, 2);
});

Deno.test('retry with the same idempotency key returns success without a second row or email', async () => {
  const h = harness();
  const base = validBody();
  assertEquals((await h.send(base)).status, 200);
  const retry = await h.send({ ...base, turnstileToken: `pass-${unique('t')}` });
  assertEquals(retry.status, 200);
  assertEquals(await json(retry), { ok: true, duplicate: true });
  assertEquals(h.store.rows.length, 1);
  assertEquals(h.emails.length, 2);
});

// ---------------------------------------------------------------- validation
Deno.test('invalid email addresses are rejected', async () => {
  const h = harness();
  for (const email of ['plainaddress', 'a@b', 'a@@b.com', 'a b@c.com', 'a@b.com\r\nBcc: victim@x.com', `${'a'.repeat(65)}@x.com`, 'a@-x.com']) {
    const response = await h.send(validBody({ email }));
    assertEquals(response.status, 400, email);
    assertEquals((await json(response)).fields, ['email']);
  }
  assertEquals(h.store.rows.length, 0);
});

Deno.test('message over 2,000 characters is rejected; exactly 2,000 is accepted', async () => {
  const h = harness();
  const tooLong = await h.send(validBody({ message: 'x'.repeat(2001) }));
  assertEquals(tooLong.status, 400);
  assertStringIncludes(String((await json(tooLong)).error), 'too long');
  assertEquals((await h.send(validBody({ message: 'y'.repeat(2000) }))).status, 200);
});

Deno.test('oversized payload is rejected with 413 (declared and streamed)', async () => {
  const h = harness();
  const big = validBody({ message: 'z'.repeat(20000) });
  const declared = await h.send(big);
  assertEquals(declared.status, 413);
  // No Content-Length: the stream is cut off as soon as it passes the limit.
  const stream = new ReadableStream({
    start(controller) {
      for (let i = 0; i < 40; i++) controller.enqueue(new TextEncoder().encode('a'.repeat(1024)));
      controller.close();
    },
  });
  const request = new Request('http://localhost/functions/v1/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: 'https://k2financials.com', 'cf-connecting-ip': randomIp() },
    body: stream,
    duplex: 'half', // required for streaming request bodies
  } as RequestInit);
  assertEquals((await handleContactRequest(request, h.deps)).status, 413);
  assert(h.store.eventTypes().every((type) => type === 'payload_too_large'));
});

Deno.test('unexpected fields, wrong types, bad JSON and bad content type are rejected', async () => {
  const h = harness();
  assertEquals((await h.send(validBody({ isAdmin: true }))).status, 400);
  assertEquals((await h.send(validBody({ status: 'contacted' }))).status, 400);
  assertEquals((await h.send(validBody({ name: ['array'] }))).status, 400);
  assertEquals((await h.send(validBody({ message: 42 }))).status, 400);
  assertEquals((await h.send('{"type":"contact",')).status, 400);
  assertEquals((await h.send('[1,2,3]')).status, 400);
  const wrongType = contactRequest(validBody(), { headers: { 'Content-Type': 'text/plain' } });
  assertEquals((await handleContactRequest(wrongType, h.deps)).status, 415);
  assertEquals(h.store.rows.length, 0);
});

Deno.test('phone, service, name and sourcePage rules are enforced', async () => {
  const h = harness();
  assertEquals((await h.send(validBody({ phone: 'call me maybe' }))).status, 400);
  assertEquals((await h.send(validBody({ phone: '12' }))).status, 400);
  assertEquals((await h.send(validBody({ service: 'Crypto Moonshots' }))).status, 400);
  assertEquals((await h.send(validBody({ name: '<img src=x onerror=alert(1)>' }))).status, 400);
  assertEquals((await h.send(validBody({ name: '' }))).status, 400);
  assertEquals((await h.send(validBody({ sourcePage: 'javascript:alert(1)' }))).status, 400);
  assertEquals((await h.send(validBody({ idempotencyKey: 'not-a-uuid' }))).status, 400);
  assertEquals((await h.send(validBody({ phone: '' , service: '' }))).status, 200);
  assertEquals((await h.send(validBody({ name: "Zoë O'Brien-Smith" }))).status, 200);
  assertEquals((await h.send(validBody({ phone: '+1 (416) 555-0123' }))).status, 200);
});

Deno.test('stored XSS / SQL payloads are stored as plain text and escaped in emails', async () => {
  const h = harness();
  const payload = `<script>alert('x')</script> '; DROP TABLE contact_submissions; --`;
  assertEquals((await h.send(validBody({ message: payload }))).status, 200);
  assertEquals(h.store.rows[0].message, payload);
  const html = h.emails[0].html;
  assertFalse(html.includes('<script>'));
  assertStringIncludes(html, '&lt;script&gt;');
});

Deno.test('control characters are stripped; subject and headers cannot carry CR/LF', async () => {
  const h = harness();
  const response = await h.send(validBody({ name: 'Jane\u0000 Doe', message: 'Hi\u202Ethere\u0007 friend' }));
  assertEquals(response.status, 200);
  assertEquals(h.store.rows[0].name, 'Jane Doe');
  assertEquals(h.store.rows[0].message, 'Hithere friend');
  for (const email of h.emails) assertFalse(/[\r\n]/.test(email.subject));
  assertEquals(headerSafe('Hello\r\nBcc: evil@example.com'), 'Hello Bcc: evil@example.com');
});

// ---------------------------------------------------------------- origin / method
Deno.test('unknown origin and missing origin are rejected; localhost only when enabled', async () => {
  const h = harness();
  assertEquals((await h.send(validBody(), { origin: 'https://evil.example' })).status, 403);
  assertEquals((await h.send(validBody(), { origin: null })).status, 403);
  assertEquals((await h.send(validBody(), { origin: 'http://localhost:5173' })).status, 403);
  const dev = harness({ CONTACT_ALLOW_LOCAL_ORIGINS: 'true' });
  assertEquals((await dev.send(validBody(), { origin: 'http://localhost:5173' })).status, 200);
  assertEquals(h.store.rows.length, 0);
  assert(h.store.eventTypes().every((type) => type === 'origin_rejected'));
});

Deno.test('non-POST methods get 405', async () => {
  const h = harness();
  const request = new Request('http://localhost/functions/v1/contact', { method: 'GET', headers: { origin: 'https://k2financials.com' } });
  assertEquals((await handleContactRequest(request, h.deps)).status, 405);
});

// ---------------------------------------------------------------- backend / email failures
Deno.test('email delivery failure: enquiry still saved, error recorded, visitor gets success', async () => {
  for (const mode of ['fail', 'throw'] as const) {
    const h = harness();
    h.brevo = mode;
    const response = await h.send(validBody());
    assertEquals(response.status, 200);
    assertEquals(h.store.rows.length, 1);
    assertFalse(h.store.rows[0].notifySent);
    assertMatch(String(h.store.rows[0].emailError), /notify:brevo_(http_401|network_error)/);
    assertFalse(String(h.store.rows[0].emailError).includes('Key not found'));
    assert(h.store.eventTypes().includes('email_failed'));
  }
});

Deno.test('database failures fail closed with 503 (rate check, token store, insert)', async () => {
  for (const part of ['rate', 'token', 'submit'] as const) {
    const h = harness();
    h.store.fail[part] = true;
    const response = await h.send(validBody());
    assertEquals(response.status, 503, part);
    assertEquals(h.emails.length, 0);
  }
});

Deno.test('logging and status-update failures never break an accepted submission', async () => {
  const h = harness();
  h.store.fail.log = true;
  h.store.fail.update = true;
  assertEquals((await h.send(validBody())).status, 200);
  assertEquals(h.store.rows.length, 1);
});

Deno.test('missing IP_SALT fails closed', async () => {
  const h = harness({ IP_SALT: '' });
  assertEquals((await h.send(validBody())).status, 503);
});

// ---------------------------------------------------------------- pure helpers
Deno.test('config parsing and defaults', () => {
  assertEquals(parseRateLimits('3/600, 10/86400'), [{ max: 3, windowSeconds: 600 }, { max: 10, windowSeconds: 86400 }]);
  assertEquals(parseRateLimits('3/0'), null);
  assertEquals(parseRateLimits('abc'), null);
  const config = createContactSecurityConfig(() => undefined);
  assertEquals(config.acceptedLimits, [{ max: 3, windowSeconds: 600 }, { max: 10, windowSeconds: 86400 }]);
  assertEquals(config.dedupeWindowSeconds, 1800);
  assertEquals(config.fields.message.maxLength, 2000);
  assertEquals(config.turnstile.required, true);
  assertEquals(config.allowLocalOrigins, false);
  assertEquals(config.trustedIpHeaders, ['cf-connecting-ip', 'x-real-ip']);
});

Deno.test('email validator edge cases', () => {
  assert(isValidEmail('first.last+tag@sub.example.co.uk'));
  assertFalse(isValidEmail('first..last@example.com'));
  assertFalse(isValidEmail('user@example'));
  assertFalse(isValidEmail('user@exa mple.com'));
});

Deno.test('validator reports only key names for unexpected fields', () => {
  const result = validateContactPayload({ ...validBody(), ['x'.repeat(100)]: 'v' }, DEFAULT_FIELD_RULES, 'contact_reference');
  assertFalse(result.ok);
  if (!result.ok) assertEquals(result.fields[0].length, 40);
});
