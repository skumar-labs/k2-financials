# Contact form security: test report

**Date:** 2026-12-18 · **Branch:** `security/contact-form-hardening`

**Where tests ran:** only on a local, disposable Docker stack: Postgres 17 (with Supabase's roles and default privileges emulated), PostgREST v12.2.8 and Deno 2.1.4.

**What was never touched:** the production Supabase project, the live website and every customer inbox. Turnstile and Brevo calls in the automated tests went to local stubs. The browser E2E used Cloudflare's published **test** keys against the real Siteverify endpoint.

## Summary

| Check | Command | Result |
|---|---|---|
| Automated security tests | `npm run test:security` | **63 passed, 0 failed**: 61 test cases plus 2 teardown steps, run from a fresh database |
| Type check | `npm run typecheck` | Passed, 0 errors |
| Lint | `npm run lint` | Passed, 0 problems |
| Production build | `npm run build` | Passed. The existing warning that the JS bundle is over 500 kB is unrelated. |
| Deno type check of the edge function and module | runs as part of `deno test` | Passed |
| Browser E2E, desktop (1024×768) and mobile (375×812) | manual run in the in-app browser | Passed (see below) |

## Automated tests

**Handler tests:** `supabase/tests/contact-security/handler.test.ts`, 37 tests. These run the full pipeline with an in-memory store that mirrors the SQL semantics, plus stubbed Turnstile and Brevo.

| # | Test | Result |
|---|---|---|
| 1 | Valid submission is stored once, notifies owner and visitor, logs accepted | ok |
| 2 | Security log never contains email, message, name or the Turnstile token | ok |
| 3 | Missing Turnstile token is rejected (400) and nothing is stored | ok |
| 4 | Invalid Turnstile token is rejected (403) | ok |
| 5 | Reused Turnstile token is rejected before Siteverify is even called | ok |
| 6 | Token Cloudflare reports as expired/duplicate is rejected | ok |
| 7–10 | Turnstile outage (HTTP 502, network error, timeout, malformed reply) fails closed with 503 | ok |
| 11 | Missing Turnstile secret fails closed with 503 | ok |
| 12 | Populated honeypot is silently dropped: 200, nothing stored, nothing sent | ok |
| 13 | Honeypot wins even when other fields are invalid | ok |
| 14 | 4th accepted submission from one IP within 10 minutes gets 429 + `Retry-After` | ok |
| 15 | Daily limit: the 11th accepted submission in 24h is limited even after the 10-minute window | ok |
| 16 | Attempt limit counts failed requests too (11th bad request → 429) | ok |
| 17 | `X-Forwarded-For` cannot be used to rotate identities | ok |
| 18 | Rate limits are configurable from the environment | ok |
| 19 | Identical content from the same email within 30 minutes → 409, emailed once (case and whitespace normalized; new token, key and IP) | ok |
| 20 | Same content after the duplicate window is accepted again | ok |
| 21 | Retry with the same idempotency key → success, no second row or email | ok |
| 22 | Invalid email addresses rejected (incl. `a@b.com\r\nBcc: …`, a 65-character part before the `@`, `a@-x.com`) | ok |
| 23 | Message over 2,000 characters rejected; exactly 2,000 accepted | ok |
| 24 | Oversized payload → 413, both when the length is declared and when the body is streamed | ok |
| 25 | Unexpected fields (`isAdmin`, `status`), wrong types, bad JSON, JSON arrays and the wrong content type are rejected | ok |
| 26 | Phone, service allow-list, name, `sourcePage` (`javascript:`) and idempotency-key rules are enforced | ok |
| 27 | Stored XSS and SQL payloads are stored as plain text and escaped in emails | ok |
| 28 | Control and bidi characters are stripped; subject and headers cannot carry CR/LF | ok |
| 29 | Unknown and missing origins rejected; localhost only when explicitly enabled | ok |
| 30 | Non-POST methods get 405 | ok |
| 31 | Email delivery failure (HTTP 401 or unreachable): enquiry saved, error recorded, visitor gets success, no Brevo response text stored | ok |
| 32 | Database failures fail closed with 503 (rate check, token store, insert) | ok |
| 33 | Logging and status-update failures never break an accepted submission | ok |
| 34 | Missing `IP_SALT` fails closed | ok |
| 35–37 | Config parsing and defaults; email validator edge cases; unexpected keys reported by name only | ok |

**Integration tests:** `supabase/tests/contact-security/integration.test.ts`, 16 tests. These run the real edge function code (`contact/app.ts`) through real supabase-js and PostgREST against the real migration.

| # | Test | Result |
|---|---|---|
| 38 | End to end: valid submission stored via `contact_submit`, emails recorded, accepted logged | ok |
| 39 | **Concurrency:** 10 simultaneous valid submissions from one IP → exactly 3 accepted, 7 × 429 | ok |
| 40 | **Concurrency:** identical enquiry sent 6 times at once from 6 IPs → 1 row, 1 notification + 1 auto-reply, 5 × 409 | ok |
| 41 | **Concurrency:** same idempotency key retried 5 times at once → 1 row, the rest replay | ok |
| 42 | **Concurrency:** the same Turnstile token used in parallel 5 times → accepted once, 4 × 403 | ok |
| 43 | Attempt limit persists in Postgres: 11th request (all invalid) → 429 | ok |
| 44 | Turnstile outage → 503, nothing stored. Brevo outage → saved with `email_error` | ok |
| 45 | SQL: `Retry-After` and the 24-hour window are computed correctly in the database | ok |
| 46, 48 | **Direct DB access** as `anon` and as `authenticated`: SELECT, INSERT, UPDATE and DELETE are all refused on `contact_submissions` and the 3 new tables (401/403) | ok |
| 47, 49 | **Direct RPC access** as `anon` and as `authenticated`: `contact_submit`, `contact_rate_check`, `contact_consume_turnstile_token` and `contact_security_cleanup` are all refused, and no row is created | ok |
| 50 | An enquiry seeded **before** the migration is unchanged afterwards (values, status, new columns NULL) | ok |
| 51 | The security log holds no email, name, message text or tokens; IPs are stored only as 64-character hashes | ok |
| 52 | Cleanup removes only expired log, rate and token rows, never enquiries, and refuses retention values that are too short | ok |
| 53 | Non-contact request types (newsletter) still use their original path | ok |

The local DB emulates Supabase's `ALTER DEFAULT PRIVILEGES`, which grant every new object to anon/authenticated. So tests 46–49 prove the migration's own `REVOKE`s work; they don't rely on a stricter test setup.

## Browser E2E (local stack, Cloudflare test keys)

The stack was Vite (`--mode e2e`), the local gateway, the real `contact` function code, and Postgres. Turnstile used site key `1x00000000000000000000AA` with test secret `1x0000…AA`, verified by the **real** Cloudflare Siteverify. Emails were captured locally.

| Viewport | Scenario | Observed |
|---|---|---|
| Desktop 1024×768 | Fill and submit a new enquiry (message containing `<script>alert(1)</script>`) | Success panel: "Thank you! Sudhir will be in touch shortly." The row was stored with the idempotency key, `notify_sent` and `autoreply_sent` true. The owner email HTML contained `&lt;script&gt;` and no `<script>`. |
| Desktop | Honeypot markup | The field is off-screen at x≈-9494, has `tabIndex=-1`, sits inside an `aria-hidden` wrapper, and doesn't appear in the accessibility tree. |
| Mobile 375×812 | Same content again; the test key returns the same dummy token | "We could not verify that you are human…" Every typed value was kept. |
| Mobile | Same content after clearing the local token table | Success panel: "We already have your message. Sudhir will be in touch shortly." **No** second email was sent (0 captured). |
| Mobile | New enquiry once the per-IP bucket was full | Alert: "You've sent a few messages in a short time. Please try again in about 10 minutes, or call 437-374-7679…". Every typed value was kept and the button re-enabled. |
| Both | Console | No JavaScript errors. The only failed requests were the deliberate 403/409/429 responses, plus 404s for `events`/`posts`, which don't exist in the minimal test database. |

## Other forms: rate limits (follow-up change)

**File:** `supabase/tests/contact-security/form-rate-limits.test.ts`, 8 tests plus teardown. These run the real `contact` function against the real events, report-leads and newsletter migrations. The test database adds minimal stand-ins for Supabase's `auth` and `storage` schemas so those migrations load.

| Test | Result |
|---|---|
| Newsletter: 2 sign-ups per connection per 24h; the 3rd gets 429 with `Retry-After` (~24h) and is not stored; another connection is unaffected | ok |
| Event RSVP: the 3rd registration gets 429, nothing stored, no email; "already registered" still answered | ok |
| Calculator report: the 3rd report gets 429, nothing stored, no PDF emailed | ok |
| Invalid requests (bad email, non-PDF) don't use up the allowance | ok |
| Each form has its own allowance | ok |
| `X-Forwarded-For` can't be used to get a fresh allowance | ok |
| Limits are configurable per form (`NEWSLETTER_RATE_LIMITS=1/600` → 429 after 1, "about 10 minutes") | ok |
| Fails closed: missing `IP_SALT` or an unreachable database → 503, nothing stored | ok |

**Browser check:** on the local stack, the third newsletter sign-up showed "You've reached the limit for this form. Please try again in about 24 hours, or call 437-374-7679." as an alert, and the typed email was kept. The RSVP and report forms display the same server message; their wording was checked by the automated tests, not in the browser.

## Not covered, and why

- **Production behaviour of the client-IP header on Supabase.** This can only be confirmed after deploying (see CONTACT_FORM_SETUP.md, step 5a). Locally, `ip_source` was `none` for browser requests (no edge proxy) and `cf-connecting-ip` for automated tests.
- **Real Brevo delivery.** Not exercised, by design: no test email went to real inboxes.
- **A real Managed-mode challenge.** Cloudflare's test keys always pass without user interaction. The interactive challenge UI only appears with real keys on the live hostname.
- **Load and flood testing of the live site.** Not done, by design.
