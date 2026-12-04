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
- **Services grid on mobile**: carousel with cards at **full screen width** on phones (no peek of the next); two cards on tablets, three on desktop. Cards must stretch **edge to edge** — the services section is exempt from the floating-button right-spacing rule so no white strip appears on the right side of cards on phones/tablets.
- **Floating call buttons spacing rule**: the global right-side strip reserved for floating call/WhatsApp buttons applies **homepage only**, and the **services section is exempt** from it; blog and admin pages use full screen width.
- **Other mobile fixes**: utility bar sentence truncates gracefully on narrow screens; blog header collapses to a compact "Call" button on phones (full number on tablet/desktop); admin editor small-screen layout reviewed.
- Responsive across desktop and mobile; mobile menu expected.
- Tech defaults: JSX + Tailwind CSS, React hooks, Lucide React icons; `@/` path alias for `src/` imports; no extra UI/theme/icon packages unless requested.

## Decisions, constraints & rationale

- Framework: **vite-react**.
- Fixed header keeps phone/nav/CTA visible while scrolling; implemented as a single fixed unit with hero offset.
- About Us layout matches a user-provided reference image.
- Parallax implemented after the background initially appeared fixed; oversized-background + scroll-translation keeps edges covered.
- Services carousel full-width card behavior set per user request; a user-reported white space on the cards' right side was traced to the services section still inheriting the 76px floating-button padding under 1200px — fixed by exempting the services container. If it reappears elsewhere, exempt those sections too.
- Mobile responsiveness addressed after user reported the site wasn't mobile friendly; homepage-only scoping of the floating-button spacing rule was the key fix.
- Build/lint/type checks expected to pass after changes.

## Open questions & assumptions

- Exact color palette, typography, and final brand assets not yet confirmed.
- Service offerings and FAQ content details not yet specified.
- Contact form submission backend / email handler not yet discussed.
- Other homepage sections may still show the right-side white strip — awaiting user's per-section feedback after the services fix.
- Final asset sources (hero video, contact/story background images) not confirmed.