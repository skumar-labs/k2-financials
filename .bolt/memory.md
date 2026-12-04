# Project memory

## Product intent & audience

- Website for **K2 Ascenders**, a financial advisory firm serving the Greater Toronto Area.
- Homepage is a premium one-page marketing experience (video hero, service grid, About Us, story banner, "Why families trust" cards, "Your next step, made simple" steps, FAQ, contact form) aimed at converting GTA prospects into consultation inquiries.
- The project also includes **blog pages and an admin editor** beyond the homepage.

## Brand personality & voice

- Premium, modern, professional financial advisory brand.
- Trustworthy and polished; production-quality presentation expected.

## Visual design & UX direction

- **Homepage sections**: video hero, service grid, About Us, story banner, "Why families trust us" (4 cards), "Your next step, made simple" (4 step cards), FAQ, contact form.
- **Header is fixed**: top utility bar (phone link) + main nav row (logo, menu, consultation CTA) pinned together; hero spacing offsets to avoid layout shift.
- **About Us layout**: exactly two images grouped left; content right (badge, quote, stats, button, animations). No extra image on the right.
- **Story banner**: visible scroll-based parallax via oversized background translated across its travel range (not fixed).
- **Contact section**: subtle background image with cream overlay so form/details stay readable.
- **Homepage-wide symmetric margins (current rule)**: the old per-section right-strip exemptions were removed entirely; every homepage section now uses the same symmetric left/right margins on phones and tablets — including FAQ, "Have questions?" band, client stories, and contact form. Obsolete marker classes were cleaned up.
- **Floating call buttons**: homepage-only spacing handled via the uniform margins; blog and admin pages use full screen width. Only the footer still reserves small right-side space to clear the floating buttons.
- **Other mobile fixes**: utility bar sentence truncates gracefully on narrow screens; blog header collapses to a compact "Call" button on phones (full number on tablet/desktop); admin editor small-screen layout reviewed.
- Services cards behavior: full-screen-width carousel cards (no peek) on phones, two per view on tablets, three on desktop.
- Responsive across desktop and mobile; mobile menu expected.
- Tech defaults: JSX + Tailwind CSS, React hooks, Lucide React icons; `@/` path alias for `src/` imports; no extra UI/theme/icon packages unless requested (see `.bolt/prompt`).

## Decisions, constraints & rationale

- Framework: **vite-react**.
- Fixed header keeps phone/nav/CTA visible while scrolling; implemented as a single fixed unit with hero offset.
- About Us layout matches a user-provided reference image.
- Parallax implemented after the background initially appeared fixed; oversized-background + scroll-translation keeps edges covered.
- The right-side floating-button strip was intrusive on mobile; after iterative per-section removal, user asked for consistent symmetric margins across **all** homepage sections — resolved by removing the strip homepage-wide rather than keeping exemptions. Apply this uniform-margin pattern to any new sections by default.
- Mobile responsiveness addressed after user reported the site wasn't mobile friendly; homepage-only scoping of floating-button rules was the key fix.
- Build/lint/type checks expected to pass after changes.

## Open questions & assumptions

- Exact color palette, typography, and final brand assets not yet confirmed.
- Service offerings and FAQ content details not yet specified.
- Contact form submission backend / email handler not yet discussed.
- Final asset sources (hero video, contact/story background images) not confirmed.
- Whether floating call buttons should also appear on blog/admin pages (currently homepage-only) is unconfirmed.