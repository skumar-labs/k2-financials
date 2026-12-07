# Project memory

## Product intent & audience

- Website for **K2 Financials** (renamed from "K2 Ascenders"), a financial advisory firm serving the Greater Toronto Area; live domain **k2financials.com**.
- Premium one-page marketing homepage (video hero, service grid, About Us, story banner, "Why families trust" cards, "Your next step, made simple" steps, FAQ, contact form) aimed at converting GTA prospects into consultation inquiries.
- Also includes blog pages (with published posts), a password-protected admin editor/dashboard, a `/privacy` page, and a 404 page.
- Advisor is Sudhir Suru, licensed insurance advisor; contact phone 437-374-7679.

## Brand personality & voice

- Premium, modern, professional financial advisory brand; trustworthy and polished, production-quality expected.
- 404 page uses on-brand dark styling with friendly tone ("This page took a wrong turn") and homepage/blog CTAs plus call/WhatsApp links.
- Form copy tone: friendly reassurance with a 1-business-day reply promise; error copy directs users to call 437-374-7679.
- Service copy in plain language (3–4 sentences per service in modals).

## Visual design & UX direction

- **Homepage sections**: video hero, service grid, About Us, story banner, "Why families trust us" (4 cards), "Your next step, made simple" (4 step cards), FAQ, contact form.
- **Fixed header**: top utility bar (phone link) + main nav (logo, menu, consultation CTA) as one pinned unit; hero spacing offsets to avoid layout shift.
- **Logo**: user-supplied transparent `k2financials-icon.png` in a rounded square frame with **white background** and gold border — header, footer, blog header, admin sign-in; favicon + web manifest in place.
- **About Us**: exactly two images grouped left; content right (badge, quote, stats, button, animations). "More about us" button scrolls up to #about.
- **Story banner**: scroll-based parallax via oversized background translated across its travel range (not fixed).
- **Contact section**: subtle background image with cream overlay; privacy note under send button ("By submitting, you agree to our Privacy Policy" → `/privacy`).
- **Uniform symmetric margins rule**: every homepage section uses the same left/right margins on phones/tablets; floating call buttons are homepage-only; blog/admin full width; footer reserves right-side space for floating buttons.
- Service cards: full-width carousel (no peek) on phones, two per view on tablets, three on desktop.
- **Service modals**: each service's "Learn more" opens a modal with photo, 3–4 plain-language sentences, and a "Book a free consultation" pill button that closes the modal and scrolls to #contact. Closes via X, backdrop click, Escape key. Modal button must pass its close handler (don't let a link-href variant swallow it).
- **Image alt text**: never use the word "placeholder"; write descriptive alts (e.g. "Sudhir Suru, licensed insurance advisor", "Family reviewing life insurance coverage together").
- **Form UX pattern (contact + newsletter)**: success replaces form with a styled thank-you panel ("Thank you! Sudhir will be in touch shortly." + "Send another message" link for contact; inline success for newsletter); inline error below; "Sending…" disabled button state; offscreen honeypot field (`company`, tabIndex=-1, autocomplete=off); newsletter has required consent checkbox. Keep this pattern for any new forms.
- Responsive across desktop/mobile; utility bar truncates gracefully on narrow screens; blog header collapses to a compact "Call" button on phones.
- Tech defaults: JSX + Tailwind, React hooks, Lucide React icons; `@/` alias for `src/`; no extra UI/icon packages unless requested (per `.bolt/prompt`).

## Decisions, constraints & rationale

- Framework: **vite-react**; react-router with routes for home, blog, post, `/privacy`, catch-all 404.
- Parallax via oversized-background + scroll-translation after a fixed-background attempt failed.
- **Site renamed to "K2 Financials"** in all visitor-facing surfaces; a database setup record still holds the old name (not visitor-facing, left as-is).
- **Public email is now `info@k2financials.com`** everywhere visitors see it (contact section, blog/privacy links, JSON-LD schema); the Gmail address was removed from visitor-facing code. Admin sign-in account unchanged (personal login, not visitor-facing). Mailbox must actually exist with the domain's email provider.
- **SEO**: `public/robots.txt` and `public/sitemap.xml` (static snapshot of home, /blog, published posts, /privacy; manual updates when posts publish). og:image/twitter:image use full URLs `https://k2financials.com/sudhir-1.png`; canonical on homepage; JSON-LD `FinancialService` schema listing GTA cities, phone, email, advisor details.
- **Privacy page** (`/privacy`): PIPEDA-style plain-language policy; linked in footer and under contact form.
- **Form backend replaced Formspree with Supabase + Edge Function + Brevo** (`supabase/functions/contact`):
  - Tables `contact_submissions` and `newsletter_subscribers` with RLS on and **no policies** — only the edge function (service role) writes. Indexes on (ip_hash, created_at desc).
  - Function: `verify_jwt = false`; CORS restricted to `ALLOWED_ORIGINS` secret; POST only; honeypot (`company`) silently returns ok; server-side validation; SHA-256+`IP_SALT` hashed IP rate limit of 5 per 10 minutes.
  - Contact flow: insert row → Brevo notification to Sudhir (replyTo = visitor) → branded auto-reply to visitor (1 business day, 437-374-7679, "not financial advice" disclaimer) → update status columns. Brevo failure still saves the row and returns 200.
  - Newsletter flow: upsert with fixed consent_text, then Brevo contacts API add to list (`brevo_synced`).
  - Responses always `{ ok, error? }`; no stack traces or keys exposed.
  - Frontend uses `supabase.functions.invoke('contact', ...)` with `sourcePage: location.pathname`.
- **Secrets required in Supabase** (never hardcoded): `BREVO_API_KEY`, `SENDER_EMAIL`, `SENDER_NAME` (="K2 Financials"), `NOTIFY_TO_EMAIL`, `BREVO_LIST_ID`, `ALLOWED_ORIGINS` (="https://k2financials.com,https://www.k2financials.com"), `IP_SALT`.
- Build/lint/type checks expected to pass after changes.

## Open questions & assumptions

- Secrets may not all be set yet — email sending is inactive until configured; preview/localhost origins will be rejected by CORS until added to `ALLOWED_ORIGINS` or tested on the live domain.
- New: whether the `info@k2financials.com` mailbox exists / can receive mail is unconfirmed (user was told to verify).
- Exact color palette, typography, and final brand assets beyond the icon not yet confirmed.
- Final asset sources (hero video, contact/story background images) not confirmed.
- Whether floating call buttons should appear on blog/admin pages (currently homepage-only) is unconfirmed.
- Sitemap must be manually updated when new posts are published; auto-generation not yet requested.
- Brevo list ID and notify inbox values depend on user setup in the Brevo account; notify inbox may need updating from the old Gmail address.