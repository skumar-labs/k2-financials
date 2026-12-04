# Project memory

## Product intent & audience

- Website for **K2 Ascenders**, a financial advisory firm serving the Greater Toronto Area.
- Homepage is a premium one-page marketing experience (video hero, service grid, About Us, story banner, interactive FAQ, contact form) aimed at converting GTA prospects into consultation inquiries.
- The project also includes **blog pages and an admin editor** (beyond the one-page homepage).

## Brand personality & voice

- Premium, modern, professional financial advisory brand.
- Trustworthy and polished; production-quality presentation expected.

## Visual design & UX direction

- **Homepage sections**: video hero, service grid, About Us, story banner, FAQ, contact form.
- **Header is fixed**: top utility bar (phone link) + main nav row (logo, menu, consultation CTA) pinned together; hero spacing offsets to avoid layout shift.
- **About Us layout**: exactly two images grouped left; content right (badge, quote, stats, button, animations). No extra image on the right.
- **Story banner**: visible scroll-based parallax via oversized background translated across its travel range (not fixed).
- **Contact section**: subtle background image with cream overlay so form/details stay readable.
- **Services grid on mobile**: cards render in a carousel where each card takes **full screen width** on phones (no peek of the next); two cards on tablets, three on desktop.
- **Mobile friendliness (other fixes)**:
  - Global right-side spacing rule that reserved a strip for the homepage's floating call buttons was scoped to **homepage only** — blog and admin pages now use full screen width.
  - Top utility bar's long sentence truncates gracefully on narrow screens.
  - Blog header collapses to a compact "Call" button on phones; full phone number shows on tablet/desktop.
  - Admin editor small-screen layout was reviewed as another mobile pain point.
- Responsive across desktop and mobile; mobile menu expected.
- Tech defaults: JSX + Tailwind CSS, React hooks, Lucide React icons; `@/` path alias for `src/` imports; no extra UI/theme/icon packages unless requested.

## Decisions, constraints & rationale

- Framework: **vite-react**.
- Fixed header per user request to keep phone/nav/CTA visible while scrolling; implemented as a single fixed unit with hero offset.
- About Us layout matches a user-provided reference image.
- Parallax implemented after the background initially appeared fixed; oversized-background + scroll-translation keeps edges covered.
- Services carousel breakpoint behavior set per user request: full-width cards on phones for readability, multi-card rows preserved on larger screens.
- Mobile responsiveness addressed after user reported the site wasn't mobile friendly; homepage-only scoping of the floating-button spacing rule was the key fix.
- Build/lint/type checks expected to pass after changes.

## Open questions & assumptions

- Exact color palette, typography, and final brand assets not yet confirmed.
- Service offerings and FAQ content details not yet specified.
- Contact form submission backend / email handler not yet discussed.
- Specific mobile sections may still be off — awaiting user's device-specific feedback (which pages/sections look cramped, cut off, or misaligned).
- Final asset sources (hero video, contact/story background images) not confirmed.