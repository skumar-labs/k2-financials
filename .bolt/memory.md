# Project memory

## Product intent & audience

- Website for **K2 Ascenders**, a financial advisory firm serving the Greater Toronto Area.
- Homepage is a premium one-page marketing experience (video hero, service grid, About Us, story banner, "Why families trust" cards, interactive FAQ, contact form) aimed at converting GTA prospects into consultation inquiries.
- The project also includes **blog pages and an admin editor** (beyond the one-page homepage).

## Brand personality & voice

- Premium, modern, professional financial advisory brand.
- Trustworthy and polished; production-quality presentation expected.

## Visual design & UX direction

- **Homepage sections**: video hero, service grid, About Us, story banner, "Why families trust us" (4 cards), "Your next step, made simple" (4 step cards), FAQ, contact form.
- **Header is fixed**: top utility bar (phone link) + main nav row (logo, menu, consultation CTA) pinned together; hero spacing offsets to avoid layout shift.
- **About Us layout**: exactly two images grouped left; content right (badge, quote, stats, button, animations). No extra image on the right.
- **Story banner**: visible scroll-based parallax via oversized background translated across its travel range (not fixed).
- **Contact section**: subtle background image with cream overlay so form/details stay readable.
- **Floating call buttons spacing rule (76px right strip)**: applies homepage-only; blog and admin pages use full screen width.
- **Sections exempt from the right strip so far**: services cards, "Why families trust us" section + cards, "Your next step, made simple" section + step cards. On phones, services cards are full-screen-width carousel cards (no peek), two per view on tablets, three on desktop.
- **Symmetric side margins (latest)**: exempted sections now use the same small margin on **both** left and right sides on phones/tablets — no right-edge-touching with normal left space. Standing offer made to extend this symmetric treatment to remaining sections (FAQ, "Have questions?" band, client stories, contact) or the whole homepage.
- **Other mobile fixes**: utility bar sentence truncates gracefully on narrow screens; blog header collapses to a compact "Call" button on phones (full number on tablet/desktop); admin editor small-screen layout reviewed.
- Responsive across desktop and mobile; mobile menu expected.
- Tech defaults: JSX + Tailwind CSS, React hooks, Lucide React icons; `@/` path alias for `src/` imports; no extra UI/theme/icon packages unless requested (see `.bolt/prompt`).

## Decisions, constraints & rationale

- Framework: **vite-react**.
- Fixed header keeps phone/nav/CTA visible while scrolling; implemented as a single fixed unit with hero offset.
- About Us layout matches a user-provided reference image.
- Parallax implemented after the background initially appeared fixed; oversized-background + scroll-translation keeps edges covered.
- The right-side floating-button strip was intrusive on mobile; user has been requesting its removal section by section, and now wants **symmetric left/right margins** in exempted sections rather than full-right bleed — applied to services, trust cards, and next-step sections. Extend the same pattern if more sections are flagged.
- Mobile responsiveness addressed after user reported the site wasn't mobile friendly; homepage-only scoping of the floating-button spacing rule was the key fix.
- Build/lint/type checks expected to pass after changes.

## Open questions & assumptions

- Exact color palette, typography, and final brand assets not yet confirmed.
- Service offerings and FAQ content details not yet specified.
- Contact form submission backend / email handler not yet discussed.
- Pending decision: apply symmetric-margin treatment to remaining homepage sections (FAQ, "Have questions?" band, client stories, contact) vs. section by section; also the older question of removing the strip homepage-wide.
- Final asset sources (hero video, contact/story background images) not confirmed.