# Project memory

## Product intent & audience

- Website for **K2 Financials** (renamed from "K2 Ascenders" — renamed site-wide across header/footer logos, blog, admin, SEO metadata), a financial advisory firm serving the Greater Toronto Area.
- Premium one-page marketing homepage (video hero, service grid, About Us, story banner, "Why families trust" cards, "Your next step, made simple" steps, FAQ, contact form) aimed at converting GTA prospects into consultation inquiries.
- Also includes blog pages and a password-protected admin editor/dashboard beyond the homepage.

## Brand personality & voice

- Premium, modern, professional financial advisory brand; trustworthy and polished, production-quality expected.

## Visual design & UX direction

- **Homepage sections**: video hero, service grid, About Us, story banner, "Why families trust us" (4 cards), "Your next step, made simple" (4 step cards), FAQ, contact form.
- **Fixed header**: top utility bar (phone link) + main nav (logo, menu, consultation CTA) as one pinned unit; hero spacing offsets to avoid layout shift.
- **About Us**: exactly two images grouped left; content right (badge, quote, stats, button, animations).
- **Story banner**: visible scroll-based parallax via oversized background translated across its travel range (not fixed).
- **Contact section**: subtle background image with cream overlay for readability.
- **Uniform symmetric margins rule**: every homepage section (FAQ, "Have questions?" band, client stories, contact form included) uses the same left/right margins on phones/tablets; no per-section right-strip exemptions. Floating call buttons are homepage-only; blog/admin use full width. Only the footer reserves small right-side space to clear floating buttons.
- Services cards: full-width carousel cards (no peek) on phones, two per view on tablets, three on desktop.
- Responsive across desktop/mobile; mobile menu expected. Utility bar truncates gracefully on narrow screens; blog header collapses to a compact "Call" button on phones.
- Tech defaults: JSX + Tailwind, React hooks, Lucide React icons; `@/` alias for `src/`; no extra UI/icon packages unless requested (per `.bolt/prompt`).

## Decisions, constraints & rationale

- Framework: **vite-react**.
- Fixed header keeps phone/nav/CTA visible; implemented as a single fixed unit with hero offset.
- Parallax via oversized-background + scroll-translation after a fixed-background attempt failed.
- Floating-button right strip was intrusive on mobile; resolved by uniform margins homepage-wide. Apply this pattern to new sections by default.
- **Site renamed to "K2 Financials"** in all visitor-facing surfaces: header/footer logos, tab title, social share previews, sign-in, admin dashboard/editor, About text, testimonials, image descriptions, blog pages, password notice. A database setup record still holds the old name (not visitor-facing, left as-is).
- Build/lint/type checks expected to pass after changes.

## Open questions & assumptions

- Exact color palette, typography, and final brand assets not yet confirmed.
- Service offerings and FAQ content details not yet specified.
- Contact form submission backend / email handler not yet discussed.
- Final asset sources (hero video, contact/story background images) not confirmed.
- Displayed email remains `K2TaxAndFin@gmail.com`; whether to update to a matching K2 Financials address (e.g. `info@k2financials…`) awaits user decision.
- Whether floating call buttons should appear on blog/admin pages (currently homepage-only) is unconfirmed.