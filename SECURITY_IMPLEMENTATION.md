# Contact form security implementation

Spam, bot and abuse protection for the K2 Financials **Contact Us** form
(homepage `#contact`). Branch: `security/contact-form-hardening`.

Nothing here has been deployed. The production database, edge function, secrets
and site are unchanged until the steps in [CONTACT_FORM_SETUP.md](CONTACT_FORM_SETUP.md) are run.

---

## 1. What was there before

| Layer | Implementation |
|---|---|
| Frontend | Vite + React 18 SPA (`src/App.tsx`), static hosting on Hostinger, deployed by GitHub Actions over FTPS |
| Form | Uncontrolled `<form>` in `App.tsx`; light client checks; `supabase.functions.invoke('contact', { type: 'contact', … })` |
| Backend | One Supabase Edge Function, `contact` (`verify_jwt = false`), that also handles newsletter, event RSVP and calculator-report requests |
| Storage | `public.contact_submissions`: RLS on, **no policies**, no anon/authenticated grants (checked against the live project) |
| Email | Brevo transactional API from the edge function: an owner notification and a visitor auto-reply |
| Existing protection | Honeypot field `company`; "5 per 10 minutes" per hashed IP; basic length checks |

### Security issues found

| # | Severity | Issue |
|---|---|---|
| 1 | High | **No bot challenge.** Any script could post straight to the function. |
| 2 | High | **The rate limit failed open.** If the count query errored, the request went through anyway. |
| 3 | High | **The rate limit was not atomic.** It ran *count → insert* with no lock, so parallel requests all passed the same check. |
| 4 | High | **The client IP was spoofable.** It was taken from the *left-most* `X-Forwarded-For` value, which the client controls, so changing that header gave unlimited buckets. |
| 5 | Medium | **Only stored rows counted toward the limit.** Failed or invalid attempts were never limited, and there was no daily cap. |
| 6 | Medium | **No duplicate protection.** Double-clicks or retries created duplicate rows and sent duplicate emails. |
| 7 | Medium | **No request size cap.** `request.json()` read unbounded bodies. |
| 8 | Medium | **CORS was too open.** It always allowed `localhost`, `*.bolt.run` and `*.boltdns.net`, so anyone hosting a page on bolt.run passed the origin check. |
| 9 | Medium | **The honeypot was named `company`.** Browsers autofill "organization" into fields with that name, so real visitors could have their enquiries **silently dropped**. |
| 10 | Medium | **The auto-reply could be abused to send mail to any address**, limited only by the weak rate limit. |
| 11 | Low | **Validation was weak.** Unknown fields were accepted; name, phone, service and page were not validated; control and bidi characters were allowed; the message limit was 5,000. |
| 12 | Low | **The subject line used the raw name and service.** Brevo's JSON API blocks real header injection, but CR/LF was not stripped. |
| 13 | Low | **The frontend could double-submit.** It relied only on React state; a fast double-click could send twice. |
| 14 | Low | **Brevo error bodies (up to 300 characters) were stored in `email_error`.** |

RLS on `contact_submissions` was already correct; the public API could not read or write it.

---

## 2. What it does now

```
Browser (React)                      Supabase Edge Function `contact`              Postgres
───────────────                      ───────────────────────────────              ────────
Turnstile widget (Managed,           app.ts routes type:"contact" ──► contact-security module
interaction-only) ─ token ─┐                                       │
form + honeypot + UUID ────┴─ POST ─► 1 origin allow-list          │
idempotency key                      2 fail closed if misconfigured│
                                     3 attempt limit ──────────────┼──► contact_rate_check()      (advisory lock)
                                     4 ≤16 KB body, JSON only      │
                                     5 honeypot → silent 200       │
                                     6 strict validation           │
                                     7 Turnstile: single use ──────┼──► contact_consume_turnstile_token()
                                        + Cloudflare Siteverify    │
                                     8 atomic accept ──────────────┼──► contact_submit():
                                                                   │     replay? → duplicate? → rate limit → INSERT
                                     9 emails (new rows only) ─────┼──► Brevo
                                     + security log ───────────────┼──► contact_security_events (no PII)
```

| Control | Implementation |
|---|---|
| **Cloudflare Turnstile** | **Widget:** existing Managed widget, site key `0x4AAAAAAG2VwPwKIwbY9RtI`.<br>**Frontend:** explicit-render widget with no npm dependency (`src/pages/TurnstileWidget.tsx`). It uses `appearance: interaction-only`, so most visitors never see it. The widget mode is Managed (set on the Cloudflare dashboard).<br>**Backend:** every token is verified with Siteverify, including `remoteip` and an idempotency key. Tokens that are missing, invalid, expired or already redeemed are rejected (403/400).<br>**Fails closed:** a Cloudflare timeout, network error, 5xx, malformed reply or missing secret returns 503.<br>**Pinned:** Siteverify must report hostname `k2financials.com`/`www.k2financials.com` and action `contact`. The token is reset after every attempt. |
| **Token reuse** | Each token's SHA-256 is recorded atomically **before** Siteverify is called, so a replayed token is refused even in a parallel race. Cloudflare's own `timeout-or-duplicate` check is a second layer. |
| **Rate limits** | Persistent and stored in Postgres, keyed by a salted SHA-256 of the IP (raw IPs are never stored). Each check runs under `pg_advisory_xact_lock`, so it is atomic.<br>**Accepted submissions:** 3 per 10 minutes and 10 per 24 hours.<br>**All attempts, including failed ones:** 10 per 10 minutes and 30 per 24 hours.<br>Over the limit, the response is **429 with `Retry-After`**, and the header is exposed through CORS. |
| **Trusted IP** | The IP comes only from headers the edge overwrites (`cf-connecting-ip`, `x-real-ip`; configurable). `X-Forwarded-For` is not trusted by default. If no trusted header is present, the request falls into a shared "unknown" bucket, which is throttled together (fail safe). |
| **Honeypot** | A hidden field, `contact_reference`, that browsers don't autofill. It sits off-screen inside an `aria-hidden` wrapper with `tabindex=-1`, and password managers are told to ignore it.<br>If it's filled, the server returns 200 but stores and sends nothing, and logs the event. This check runs before field validation, so bots learn nothing from error messages. |
| **Duplicates** | The email is normalized (trimmed, lower-case), along with the name, phone digits, service and whitespace-collapsed message, and the result is SHA-256 hashed.<br>The same hash from the same email within **30 minutes** returns 409 `duplicate`; the frontend shows "We already have your message".<br>The check runs inside `contact_submit()` under a per-email advisory lock, so concurrent duplicates can't both be inserted. |
| **Idempotency** | The client sends a UUID per unique form content. `idempotency_key` has a unique index, so a retry after a lost response returns `{ ok: true, duplicate: true }` without inserting or emailing again. |
| **Validation** | A strict allow-list of keys (unknown key → 400). Every value must be a string, and raw values over 4 KB are rejected.<br>Text is normalized to NFC and C0/C1 control, bidi-override and zero-width characters are stripped.<br>**Name:** 1–120 characters; letters, numbers and `.,'’-()&` only.<br>**Email:** RFC-practical check; at most 64 characters before the `@` and 254 in total; no CR/LF.<br>**Phone:** optional; 7–15 digits.<br>**Service:** must be one of the site's services.<br>**Message:** 2–2,000 characters.<br>**`sourcePage`:** must be a path.<br>**Body:** 16 KB cap, enforced on the declared length and while streaming (413). Only `application/json` is accepted (415). |
| **SQL injection** | Every write goes through parameterized PostgREST RPC calls. Nothing is concatenated into SQL. |
| **Stored XSS** | Text is stored exactly as typed. React escapes it on display, and the email templates escape every value with `escapeHtml`. |
| **Header injection** | `headerSafe()` strips CR/LF and control characters from the subject, display names and addresses before they reach Brevo. |
| **Email** | Sent only after validation and a successful insert, and only for **newly created** rows (never on a replay or duplicate). Brevo failures are recorded as a short code (e.g. `notify:brevo_http_503`) and the visitor still gets success, because the enquiry is safely stored. The Brevo key stays server-side. |
| **Database** | 3 new tables, all with RLS on, **no policies** and every privilege revoked from `anon`/`authenticated`. 4 new functions, also revoked from `PUBLIC`/`anon`/`authenticated` and granted only to `service_role`. The lock-down on `contact_submissions` is re-asserted. No existing row is changed. |
| **Origin** | Only exact origins from `ALLOWED_ORIGINS` are accepted. `localhost` is allowed only when `CONTACT_ALLOW_LOCAL_ORIGINS=true`. A missing Origin is rejected. The `*.bolt.run` allowance no longer applies to the contact form. |
| **Logging** | `contact_security_events` stores the event type, a short reason code, the IP hash and small metadata, and is mirrored to the function logs as JSON. It never contains names, emails, message text, tokens or secrets (tested). Retention is 90 days by default: the `contact_security_cleanup()` function runs on about 2% of requests, plus daily via pg_cron if that extension is enabled. |
| **Frontend UX** | **While sending:** the button is disabled and shows a spinner, a synchronous guard blocks double-submits, and the form is marked `aria-busy` with a polite live region.<br>**On a result:** errors use `role="alert"` and successes use `role="status"`. Every message is friendly, including rate-limited (with the wait time), duplicate, verification and network errors.<br>**Form contents:** everything the visitor typed is kept when a submission fails; the form resets only after success. |

### Reusable module

`supabase/functions/_shared/contact-security/` has no dependencies and isn't tied to K2:

| File | Purpose |
|---|---|
| `config.ts` | Defaults, environment-variable overrides, and rules for rate limits, the duplicate window, Turnstile, fields and retention |
| `validation.ts` | Payload validation, normalization and the duplicate fingerprint |
| `request.ts` | Trusted IP, origin checks and size-limited body reading |
| `turnstile.ts` | Siteverify client that fails closed |
| `email.ts` | `escapeHtml`, `headerSafe` and the Brevo mailer |
| `store.ts` | `ContactStore` interface plus the Supabase implementation (RPC calls) |
| `handler.ts` | The pipeline: `handleContactRequest()` and `handleContactPreflight()` |
| `mod.ts` | Public exports |

To reuse it on another client site, see "Reusing on another site" in [CONTACT_FORM_SETUP.md](CONTACT_FORM_SETUP.md).

---

## 3. Files

**Created**
- `supabase/migrations/20261218120000_contact_form_security.sql`
- `supabase/functions/_shared/contact-security/` (`config.ts`, `validation.ts`, `request.ts`, `turnstile.ts`, `email.ts`, `store.ts`, `handler.ts`, `mod.ts`)
- `supabase/functions/contact/index.ts`: the new 3-line entry point (`Deno.serve(handleRequest)`)
- `src/pages/TurnstileWidget.tsx`, `src/lib/contactForm.ts`
- `supabase/tests/contact-security/`: `docker-compose.yml`, `db-init/*.sql`, `helpers.ts`, `local-gateway.ts`, `handler.test.ts`, `integration.test.ts`
- `SECURITY_IMPLEMENTATION.md`, `CONTACT_FORM_SETUP.md`, `SECURITY_TEST_REPORT.md`

**Modified**
- `supabase/functions/contact/index.ts` → renamed to **`app.ts`**:
  - `type: "contact"` now goes through the module.
  - The legacy contact branch was removed.
  - The request body is read once, with a 4 MB cap.
  - The parameter types of the legacy helpers changed from `ReturnType<typeof createClient>` to `SupabaseClient`. This is type-only; it fixes pre-existing Deno type-check errors.
  - Newsletter, RSVP and report behaviour is **unchanged**.
- `src/App.tsx`: the contact submit logic and form markup (honeypot, `type="tel"`, `maxLength`, widget, spinner, ARIA). No visual or design changes.
- `src/vite-env.d.ts`: `VITE_TURNSTILE_SITE_KEY`
- `.env.production` (new, committed): the public Turnstile site key for production builds
- `package.json`: the `test:security` script

**Local only, not committed** (covered by `*.local`): `.env.e2e.local`, used for the browser E2E run.

## 4. Database migration

`20261218120000_contact_form_security.sql` is additive and idempotent:

- **`contact_submissions`:** adds the nullable `email_normalized`, `dedupe_hash` and `idempotency_key` columns, a partial unique index on `idempotency_key`, and a duplicate-lookup index. Existing rows keep `NULL` and are otherwise untouched (tested).
- **New tables:** `contact_rate_events`, `contact_turnstile_tokens` and `contact_security_events`.
- **New functions:** `contact_rate_check`, `contact_consume_turnstile_token`, `contact_submit` and `contact_security_cleanup`.
- **Optional:** a pg_cron job, scheduled only if pg_cron is already installed.

The existing `CHECK (char_length(message) <= 5000)` is left alone so old rows stay valid. The 2,000-character limit is enforced in the function.

## 5. Remaining risks and follow-ups

1. **Verify the client-IP header after deploying (important).** The module trusts `cf-connecting-ip`/`x-real-ip`. If Supabase does not pass either to the function, every visitor lands in one shared "unknown" bucket, and the site-wide limit becomes 3 enquiries per 10 minutes. After deploying, check `metadata->>'ip_source'` on an `accepted` event (see the setup guide). If it reads `none`, set `TRUSTED_IP_HEADERS` to the header Supabase actually sets.
2. **The newsletter, event RSVP and calculator-report endpoints have rate limits but no Turnstile.** Since the follow-up change, each allows 2 accepted requests per connection per 24 hours (`NEWSLETTER_RATE_LIMITS`, `RSVP_RATE_LIMITS`, `REPORT_RATE_LIMITS`). The limit is atomic in Postgres, keyed by the same trusted, salted IP hash as the contact form, counts only requests that passed validation, and fails closed. Still missing on these three:
   - Turnstile
   - strict origin checking (the `*.bolt.run` allowance remains)
   - a per-recipient cap: the report endpoint emails a PDF to any address typed, so one connection can still reach 2 strangers a day
3. **Turnstile reduces automated abuse but doesn't remove it.** Paid CAPTCHA farms and real humans can still submit; the per-IP and per-email limits cap that damage.
4. **Shared IPs** (offices, campuses, mobile carrier NAT) share a bucket. 3 per 10 minutes and 10 per day is generous for a small advisory firm, and it's configurable.
5. **The visitor auto-reply still goes to whatever address is typed.** It's now bounded by Turnstile plus the limits. Set `CONTACT_SEND_AUTOREPLY=false` if it's ever abused.
6. **Failed emails are not retried.** Each one is recorded on the row (`notify_sent=false`, `email_error`) and as an `email_failed` event. Review them in the Supabase table editor; an admin view would help.
7. **Retention cleanup** happens on about 2% of requests unless pg_cron is enabled. On a very quiet site, old log rows can stay a little past 90 days.
8. **No Content-Security-Policy** is set on Hostinger. If one is added later, it must allow `https://challenges.cloudflare.com` in `script-src` and `frame-src`.
9. **The IP hash is pseudonymous personal data.** It's salted, never stored raw, and purged with the 90-day retention. It may be worth a line in the privacy policy.
