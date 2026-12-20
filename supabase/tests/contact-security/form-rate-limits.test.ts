// Rate limits on the newsletter, event RSVP and calculator report forms.
// Runs the real `contact` edge function (app.ts) against the disposable local
// Postgres + PostgREST stack, with the real migrations and the shared limiter.

import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { configureFunctionEnv, type Gateway, startGateway } from './local-gateway.ts';
import { contactRequest, randomIp, REST_URL, unique } from './helpers.ts';

const EVENT_ID = '00000000-0000-4000-8000-0000000000e1';
// Smallest valid PDF-looking payload: "%PDF-1.4\n" base64-encoded.
const PDF = btoa('%PDF-1.4\n%test report\n');
const opts = { sanitizeOps: false, sanitizeResources: false };

let gateway: Gateway;
let handleRequest: (request: Request) => Promise<Response>;

async function setup(extraEnv: Record<string, string> = {}): Promise<void> {
  if (!gateway) {
    gateway = await startGateway(0);
    handleRequest = (await import('../../functions/contact/app.ts')).handleRequest;
  }
  configureFunctionEnv(gateway, extraEnv);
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

const send = (body: unknown, ip: string) => handleRequest(contactRequest(body, { ip }));

async function count(table: string, filter: string): Promise<number> {
  const response = await fetch(`${REST_URL}/${table}?${filter}&select=id`, {
    headers: { Authorization: `Bearer ${gateway.serviceKey}` },
  });
  assertEquals(response.status, 200, await response.clone().text());
  return (await response.json()).length;
}

const newsletter = (email: string) => ({ type: 'newsletter', email, sourcePage: '/' });
const rsvp = (email: string) => ({ type: 'rsvp', eventId: EVENT_ID, name: 'Rate Test', email, guests: 1, sourcePage: '/events/x' });
const report = (email: string) => ({
  type: 'report', tool: 't4-vs-t5', fullName: 'Rate Test', email, province: 'ON', year: 2026,
  summary: 'test', newsletter: false, sourcePage: '/tools/t4-vs-t5', pdfBase64: PDF,
});

async function expectLimited(response: Response): Promise<void> {
  assertEquals(response.status, 429);
  const retryAfter = Number(response.headers.get('retry-after'));
  assert(retryAfter > 23 * 3600 && retryAfter <= 24 * 3600, `Retry-After ${retryAfter}`);
  assertEquals(response.headers.get('access-control-expose-headers'), 'Retry-After');
  const body = await response.json();
  assertEquals(body.ok, false);
  assertEquals(body.code, 'rate_limited');
  assertMatch(body.error, /^You've reached the limit for this form\. Please try again in about 24 hours, or call 437-374-7679\.$/);
}

Deno.test({ name: 'newsletter: 2 sign-ups per connection per 24h, the 3rd gets 429 and is not stored', ...opts, fn: async () => {
  await setup();
  const ip = randomIp();
  const emails = [unique('n1'), unique('n2'), unique('n3')].map((value) => `${value}@example.com`);
  for (const email of emails.slice(0, 2)) {
    const response = await send(newsletter(email), ip);
    assertEquals(response.status, 200, await response.clone().text());
    await response.body?.cancel();
  }
  await expectLimited(await send(newsletter(emails[2]), ip));
  assertEquals(await count('newsletter_subscribers', `email=eq.${encodeURIComponent(emails[2])}`), 0);
  // Another connection is unaffected.
  const other = await send(newsletter(`${unique('n4')}@example.com`), randomIp());
  assertEquals(other.status, 200);
  await other.body?.cancel();
}});

Deno.test({ name: 'event RSVP: 2 registrations per connection per 24h, the 3rd gets 429 and no email', ...opts, fn: async () => {
  await setup();
  const ip = randomIp();
  const emails = [unique('r1'), unique('r2'), unique('r3')].map((value) => `${value}@example.com`);
  for (const email of emails.slice(0, 2)) {
    const response = await send(rsvp(email), ip);
    assertEquals(response.status, 200, await response.clone().text());
    await response.body?.cancel();
  }
  const before = gateway.state.emails.length;
  await expectLimited(await send(rsvp(emails[2]), ip));
  assertEquals(gateway.state.emails.length, before, 'no email for a limited RSVP');
  assertEquals(await count('event_registrations', `email=eq.${encodeURIComponent(emails[2])}`), 0);
  // "Already registered" is answered without using up the allowance... and is still answered when limited.
  const again = await send(rsvp(emails[0]), ip);
  assertEquals(again.status, 200);
  assertEquals((await again.json()).message, "You're already registered");
}});

Deno.test({ name: 'calculator report: 2 reports per connection per 24h, the 3rd gets 429, no PDF emailed', ...opts, fn: async () => {
  await setup();
  const ip = randomIp();
  const emails = [unique('p1'), unique('p2'), unique('p3')].map((value) => `${value}@example.com`);
  for (const email of emails.slice(0, 2)) {
    const response = await send(report(email), ip);
    assertEquals(response.status, 200, await response.clone().text());
    await response.body?.cancel();
  }
  const before = gateway.state.emails.length;
  await expectLimited(await send(report(emails[2]), ip));
  assertEquals(gateway.state.emails.length, before, 'no email for a limited report');
  assertEquals(await count('report_leads', `email=eq.${encodeURIComponent(emails[2])}`), 0);
}});

Deno.test({ name: 'invalid requests do not use up the allowance', ...opts, fn: async () => {
  await setup();
  const ip = randomIp();
  for (let i = 0; i < 5; i++) {
    const bad = await send(newsletter('not-an-email'), ip);
    assertEquals(bad.status, 400);
    await bad.body?.cancel();
    const badReport = await send({ ...report(`${unique('b')}@example.com`), pdfBase64: 'bm90IGEgcGRm' }, ip);
    assertEquals(badReport.status, 400);
    await badReport.body?.cancel();
  }
  const ok = await send(newsletter(`${unique('v')}@example.com`), ip);
  assertEquals(ok.status, 200);
  await ok.body?.cancel();
}});

Deno.test({ name: 'each form has its own allowance', ...opts, fn: async () => {
  await setup();
  const ip = randomIp();
  for (let i = 0; i < 2; i++) {
    const response = await send(newsletter(`${unique('s')}@example.com`), ip);
    assertEquals(response.status, 200);
    await response.body?.cancel();
  }
  await expectLimited(await send(newsletter(`${unique('s')}@example.com`), ip));
  const rsvpResponse = await send(rsvp(`${unique('s')}@example.com`), ip);
  assertEquals(rsvpResponse.status, 200, await rsvpResponse.clone().text());
  await rsvpResponse.body?.cancel();
}});

Deno.test({ name: 'X-Forwarded-For cannot be used to get a fresh allowance', ...opts, fn: async () => {
  await setup();
  const ip = randomIp();
  for (let i = 0; i < 3; i++) {
    const response = await handleRequest(
      contactRequest(newsletter(`${unique('x')}@example.com`), { ip, headers: { 'x-forwarded-for': randomIp() } }),
    );
    if (i < 2) {
      assertEquals(response.status, 200);
      await response.body?.cancel();
    } else {
      assertEquals(response.status, 429);
      await response.body?.cancel();
    }
  }
}});

Deno.test({ name: 'limits are configurable per form from the environment', ...opts, fn: async () => {
  await setup({ NEWSLETTER_RATE_LIMITS: '1/600' });
  try {
    const ip = randomIp();
    const first = await send(newsletter(`${unique('c')}@example.com`), ip);
    assertEquals(first.status, 200);
    await first.body?.cancel();
    const second = await send(newsletter(`${unique('c')}@example.com`), ip);
    assertEquals(second.status, 429);
    const wait = Number(second.headers.get('retry-after'));
    assert(wait > 0 && wait <= 600, `Retry-After ${wait}`);
    assertMatch((await second.json()).error, /about 10 minutes/);
  } finally {
    Deno.env.delete('NEWSLETTER_RATE_LIMITS');
  }
}});

Deno.test({ name: 'fails closed: no IP salt or a broken limiter refuses the request', ...opts, fn: async () => {
  await setup();
  Deno.env.delete('IP_SALT');
  try {
    const response = await send(newsletter(`${unique('f')}@example.com`), randomIp());
    assertEquals(response.status, 503);
    await response.body?.cancel();
  } finally {
    Deno.env.set('IP_SALT', 'local-test-salt');
  }
  // Point the function at a dead database URL: the limiter cannot run, so nothing is stored.
  const email = `${unique('f')}@example.com`;
  Deno.env.set('SUPABASE_URL', 'http://127.0.0.1:9');
  try {
    const response = await send(newsletter(email), randomIp());
    assertEquals(response.status, 503);
    await response.body?.cancel();
  } finally {
    Deno.env.set('SUPABASE_URL', gateway.url);
  }
  assertEquals(await count('newsletter_subscribers', `email=eq.${encodeURIComponent(email)}`), 0);
}});

Deno.test({ name: 'teardown (form rate limits)', ...opts, fn: async () => {
  await gateway?.close();
}});
