# Contact form security: setup and deployment

Do these steps **in this order**.

| Order | Step | Why it goes here |
|---|---|---|
| 1 | Database | The new function calls RPCs that the migration creates |
| 2 | Secrets | The new function fails closed without them |
| 3 | Frontend | The new frontend also works with the old function |
| 4 | Function | — |

Every step changes production, so run them only when you're ready.

## 1. Cloudflare Turnstile

The widget already exists. Its site key, `0x4AAAAAAG2VwPwKIwbY9RtI`, is committed in `.env.production`, so every production build uses it.

1. In Cloudflare dashboard → **Turnstile**, open the widget and check:
   - **Hostnames** include `k2financials.com` and `www.k2financials.com`. Add `localhost` only if you want to try the real key locally.
   - **Widget mode** is **Managed**.
2. Copy its **Secret key** straight into Supabase (step 3 below). Don't paste it into chat, code or any committed file.
3. For local development, use Cloudflare's published test keys. Never use them in production.

   | Purpose | Site key | Secret key |
   |---|---|---|
   | Always passes | `1x00000000000000000000AA` | `1x0000000000000000000000000000000AA` |
   | Always fails | `2x00000000000000000000AB` | `2x0000000000000000000000000000000AA` |
   | Token already spent | — | `3x0000000000000000000000000000000AA` |

## 2. Environment variables

### Edge function secrets (Supabase → Edge Functions → Secrets)

| Variable | Required | Default | Notes |
|---|---|---|---|
| `TURNSTILE_SECRET_KEY` | **yes** | — | Without it, every contact submission gets 503 (fails closed). |
| `IP_SALT` | **yes** (already set) | — | Long random string. Without it, every submission gets 503. |
| `ALLOWED_ORIGINS` | **yes** (already set) | — | `https://k2financials.com,https://www.k2financials.com` |
| `BREVO_API_KEY`, `SENDER_EMAIL`, `SENDER_NAME`, `NOTIFY_TO_EMAIL` | yes (already set) | — | Unchanged |
| `TURNSTILE_EXPECTED_HOSTNAMES` | no | `k2financials.com,www.k2financials.com` | Set in `app.ts`; the token is refused if Siteverify reports any other hostname |
| `TURNSTILE_EXPECTED_ACTION` | no | `contact` | Set in `app.ts`; must match the widget's `action` |
| `CONTACT_RATE_LIMITS` | no | `3/600,10/86400` | Accepted submissions per IP, written as `max/seconds` pairs |
| `CONTACT_ATTEMPT_LIMITS` | no | `10/600,30/86400` | All requests per IP, including failed ones |
| `NEWSLETTER_RATE_LIMITS` | no | `2/86400` | Newsletter sign-ups per connection (only valid requests count) |
| `RSVP_RATE_LIMITS` | no | `2/86400` | Event registrations per connection; "already registered" replies don't count |
| `REPORT_RATE_LIMITS` | no | `2/86400` | Calculator reports emailed per connection |
| `CONTACT_DEDUPE_WINDOW_SECONDS` | no | `1800` | Duplicate window |
| `CONTACT_MESSAGE_MAX_LENGTH` | no | `2000` | |
| `CONTACT_MAX_PAYLOAD_BYTES` | no | `16384` | |
| `CONTACT_LOG_RETENTION_DAYS` | no | `90` | |
| `CONTACT_RATE_RETENTION_HOURS` | no | `48` | Minimum 25 |
| `TRUSTED_IP_HEADERS` | no | `cf-connecting-ip,x-real-ip` | Only list headers your edge **overwrites**. See step 5. |
| `CONTACT_SEND_AUTOREPLY` | no | `true` | |
| `TURNSTILE_TIMEOUT_MS` | no | `5000` | |
| `CONTACT_ALLOW_LOCAL_ORIGINS` | no | `false` | Development only. Never enable it in production. |
| `TURNSTILE_REQUIRED` | no | `true` | Leave it on. |

### Frontend build

Nothing to set. `VITE_TURNSTILE_SITE_KEY` (public) is in the committed `.env.production`, which `npm run build` reads, including in GitHub Actions. No GitHub secret is needed. Development builds don't read that file; for local development put `VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA` (Cloudflare's test key) in `.env.local`.

## 3. Deploy

```bash
# 1. Database (additive: new columns, tables and functions; no existing data changes)
supabase link --project-ref qhqwbepmazryibyfcogu
supabase db push        # applies 20261218120000_contact_form_security.sql

# 2. Secrets
#    Or paste it in Supabase dashboard → Edge Functions → Secrets → TURNSTILE_SECRET_KEY.
#    The CLI form below keeps it out of your shell history (type it at the hidden prompt):
read -rsp 'Turnstile secret: ' TS; echo
printf 'TURNSTILE_SECRET_KEY=%s\n' "$TS" > /tmp/ts.env && supabase secrets set --env-file /tmp/ts.env; rm -f /tmp/ts.env; unset TS

# 3. Frontend: merge to main. The workflow builds (site key from .env.production)
#    and uploads to Hostinger.

# 4. Edge function (the CLI bundles ../_shared automatically)
supabase functions deploy contact --no-verify-jwt
```

Notes:

- **Use the Supabase CLI (or the Supabase MCP `deploy_edge_function` with every file) to deploy the function.** Earlier deploys came from Bolt (`supabase/functions-deploy-state.json`). Make sure whatever tool you use uploads `supabase/functions/_shared/contact-security/*` together with `contact/index.ts` and `contact/app.ts`.
- **`verify_jwt = false` stays as before** (in `supabase/config.toml`). The function does its own checks.

## 4. Rollback

**Function:** redeploy the previous version:

```bash
git checkout main~1 -- supabase/functions/contact && supabase functions deploy contact --no-verify-jwt
```

Or pick the previous version in the dashboard.

**Migration:** it can stay in place. It's additive, and the old function ignores the new objects.

**Frontend:** revert the merge commit. The old frontend sends no Turnstile token, so it only works with the old function. Roll back the function first.

## 5. After deploying: checks

Run these in the SQL editor.

```sql
-- a) Send one real enquiry from the live site, then:
select created_at, event_type, reason, metadata
from contact_security_events order by id desc limit 10;
-- Expect an 'accepted' row whose metadata->>'ip_source' is 'cf-connecting-ip' (or 'x-real-ip').
-- If it is 'none', all visitors share one rate-limit bucket: find which header
-- Supabase sets and put it in TRUSTED_IP_HEADERS.

-- b) Email delivery
select created_at, notify_sent, autoreply_sent, email_error
from contact_submissions order by created_at desc limit 5;

-- c) Abuse overview (last 7 days)
select event_type, count(*) from contact_security_events
where created_at > now() - interval '7 days' group by 1 order by 2 desc;
```

Also confirm the Turnstile dashboard shows the solves.

## 6. Run the tests locally

You need Docker Desktop. Nothing touches production and no real email is sent.

```bash
npm run test:security          # 63 tests: handler + Postgres/PostgREST integration + other forms' limits
npm run typecheck && npm run lint && npm run build
```

Browser test against the local stack:

```bash
docker compose -f supabase/tests/contact-security/docker-compose.yml --profile e2e up -d gateway
# .env.e2e.local: VITE_SUPABASE_URL=http://localhost:54321, VITE_SUPABASE_ANON_KEY=<anonKey from the
# gateway log>, VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA
npx vite --mode e2e --port 5180
# Captured emails:  curl http://localhost:54321/__test/emails
# Reset tokens and rate limits between runs:  curl -X POST http://localhost:54321/__test/reset
docker compose -f supabase/tests/contact-security/docker-compose.yml --profile e2e down -v
```

The test site key always returns the same dummy token. A second submit in the same session is therefore correctly refused as a reused token unless you call `/__test/reset` first.

## 7. Reusing on another site

1. Copy `supabase/functions/_shared/contact-security/` and the migration file.
2. In the site's edge function:

   ```ts
   import { createBrevoMailer, createContactSecurityConfig, createSupabaseStore,
            handleContactPreflight, handleContactRequest } from '../_shared/contact-security/mod.ts';

   const config = createContactSecurityConfig((k) => Deno.env.get(k), {
     formName: 'contact',
     fields: { service: { required: false, maxLength: 80, allowed: ['Service A', 'Service B'] } },
   });
   Deno.serve((req) => req.method === 'OPTIONS'
     ? handleContactPreflight(req, config)
     : handleContactRequest(req, {
         config,
         store: createSupabaseStore(createClient(url, serviceRoleKey)),
         mailer: createBrevoMailer({ apiKey, sender: { email, name } }),
         notifyTo: ownerEmail,
         templates: { notification: (f, m) => ({ subject, html, text }), autoReply: (f) => ({ subject, html, text }) },
       }));
   ```

   Templates receive raw values and **must** use `escapeHtml()`.
3. On the frontend, send `{ type, name, email, phone, service, message, sourcePage, turnstileToken, idempotencyKey, contact_reference: '' }`. Copy `src/pages/TurnstileWidget.tsx` and `src/lib/contactForm.ts`.
4. **Other mail providers:** implement the `Mailer` interface (a single `send()` method).
5. **Other databases:** implement `ContactStore`. Keep the duplicate check, the accepted-rate limit and the insert in one atomic operation.

Everything needed runs on free tiers: Cloudflare Turnstile, Supabase, and Brevo's existing plan. No new paid service is required.
