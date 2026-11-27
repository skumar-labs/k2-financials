# Project memory

## Product intent & audience

- One-page marketing website for **K2 Ascenders**, a financial advisory firm serving the Greater Toronto Area.
- Goal: present services, build trust, and drive consultation inquiries via a contact form.
- Audience: prospective financial advisory clients in the GTA.

## Brand personality & voice

- Premium, modern, professional financial advisory brand.
- Trustworthy and polished; production-quality presentation expected.

## Visual design & UX direction

- Single-page layout with sections: video hero, service grid, About Us, story banner, interactive FAQ, contact form.
- **Header is fixed**: top utility bar (phone link) and main navigation row (logo, menu items, consultation CTA) pinned together at top during scroll.
- Hero spacing preserved so content does not jump when the fixed header is applied.
- **About Us section layout**: exactly two images grouped on the left; About Us content on the right (badge, quote, stats, button, animations included). No extra supporting image on the right side.
- **Story banner ("Discover the story behind us")**: background image has a visible scroll-based parallax effect (not fixed). Background is oversized relative to the banner and translated along its travel range during scroll so edges stay covered while the image moves smoothly.
- **Contact section**: background image added with a cream overlay to keep form and details readable; photo should be subtle, not overpower content.
- Responsive across desktop and mobile (mobile menu expected).
- Tech defaults: JSX + Tailwind CSS, React hooks, Lucide React icons; `@/` path alias for `src/` imports.
- No extra UI/theme/icon packages beyond template defaults unless explicitly requested.

## Decisions, constraints & rationale

- Framework: **vite-react**.
- Fixed header chosen by user request to keep phone link, navigation, logo, and CTA visible while scrolling.
- Implementation keeps utility bar and nav as a single fixed unit and offsets hero to avoid layout shift.
- About Us layout chosen by user to match a reference image: two photos on left, content on right; extra right-side image removed.
- Story banner parallax implemented per user request after the image appeared fixed; approach uses oversized background + scroll-driven translation to keep coverage while moving visibly.
- Contact section background image added per user request; cream overlay chosen to maintain readability of form fields and contact details.
- Build/lint/type checks are expected to pass after changes.

## Open questions & assumptions

- Exact color palette, typography, and final brand assets not yet confirmed.
- Service offerings and FAQ content details not yet specified.
- Contact form submission backend / email handler not yet discussed.
- Mobile menu behavior beyond general responsiveness not detailed.
- Contact background image source/final asset not yet confirmed.