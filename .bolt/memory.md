# Project memory

## Product intent & audience

- Website for **K2 Financials** (renamed from "K2 Ascenders"), a financial advisory firm serving the Greater Toronto Area; live domain **k2financials.com**.
- Premium one-page marketing homepage (video hero, service grid, About Us, story banner, "Why families trust" cards, "Your next step, made simple" steps, FAQ, contact form) aimed at converting GTA prospects into consultation inquiries.
- Also includes blog pages (with published posts), a password-protected admin editor/dashboard, and now a `/privacy` page and 404 page.

## Brand personality & voice

- Premium, modern, professional financial advisory brand; trustworthy and polished, production-quality expected.
- 404 page uses on-brand dark styling with friendly tone ("This page took a wrong turn") and homepage/blog CTAs plus call/WhatsApp links.

## Visual design & UX direction

- **Homepage sections**: video hero, service grid, About Us, story banner, "Why families trust us" (4 cards), "Your next step, made simple" (4 step cards), FAQ, contact form.
- **Fixed header**: top utility bar (phone link) + main nav (logo, menu, consultation CTA) as one pinned unit; hero spacing offsets to avoid layout shift.
- **Logo**: user-supplied transparent `k2financials-icon.png` inside a rounded square frame with **white background** and gold border — across homepage header, footer, blog header, and admin sign-in. Favicon in head; web manifest exists for Android bookmark icons.
- **About Us**: exactly two images grouped left; content right (badge, quote, stats, button, animations).
- **Story banner**: scroll-based parallax via oversized background translated across its travel range (not fixed).
- **Contact section**: subtle background image with cream overlay; short consent note with `/privacy` link sits directly under the send button.
- **Uniform symmetric margins rule**: every homepage section uses the same left/right margins on phones/tablets; floating call buttons are homepage-only; blog/admin use full width; footer reserves small right-side space for floating buttons.
- Services cards: full-width carousel cards (no peek) on phones, two per view on tablets, three on desktop.
- Responsive across desktop/mobile; utility bar truncates gracefully on narrow screens; blog header collapses to a compact "Call" button on phones.
- Tech defaults: JSX + Tailwind, React hooks, Lucide React icons; `@/` alias for `src/`; no extra UI/icon packages unless requested (per `.bolt/prompt`).

## Decisions, constraints & rationale

- Framework: **vite-react**; react-router with routes for home, blog, post, `/privacy`, and a catch-all 404.
- Fixed header keeps phone/nav/CTA visible; parallax via oversized-background + scroll-translation after a fixed-background attempt failed.
- Floating-button right strip was intrusive on mobile; resolved by uniform margins homepage-wide. Apply this pattern to new sections by default.
- **Site renamed to "K2 Financials"** in all visitor-facing surfaces; a database setup record still holds the old name (not visitor-facing, left as-is).
- **Brand icon**: `k2financials-icon.png` used everywhere; white square background chosen because the logo image is transparent.
- **SEO**: `public/robots.txt` (allows all, blocks admin, points to sitemap) and `public/sitemap.xml` (home, /blog, each published post, /privacy — currently a static snapshot of 3 posts; auto-generation offered but not requested). og:image/twitter:image use full URLs `https://k2financials.com/sudhir-1.png`; canonical link on homepage; JSON-LD `FinancialService` schema listing GTA cities (Toronto, Mississauga, Brampton, Markham, Vaughan, Scarborough), phone, email, advisor details.
- **Privacy page** (`/privacy`): PIPEDA-style plain-language policy (collection, consent, CASL-compliant email practices, access rights, contact Sudhir about privacy); linked in homepage footer and under contact form.
- Build/lint/type checks expected to pass after changes.

## Open questions & assumptions

- Exact color palette, typography, and final brand assets beyond the icon not yet confirmed.
- Service offerings and FAQ content details not yet specified.
- Contact form submission backend / email handler not yet discussed.
- Final asset sources (hero video, contact/story background images) not confirmed.
- Displayed email remains `K2TaxAndFin@gmail.com`; whether to update to a matching K2 Financials address awaits user decision.
- Whether floating call buttons should appear on blog/admin pages (currently homepage-only) is unconfirmed.
- Sitemap must be manually updated when new posts are published; auto-generation not yet requested.