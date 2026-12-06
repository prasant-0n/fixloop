# Design System: FixLoop

**Project ID:** projects/15768390846355077906

## 1. Visual Theme & Atmosphere

Grounded, calibrated, utilitarian light-first workshop aesthetic — like a precision home-repair dispatch board paired with an itemized INR service receipt. Clarity comes from quiet hierarchy rather than visual decoration: warm stone-paper surfaces, crisp `1px` hairline borders, compact tabular monospace metadata (`REQ-2041 · INR 1,150.00 · 14:30 IST`), and disciplined `4px`-grid spacing.

## 2. Color Palette & Roles

- **Warm Stone Paper (`#f7f6f2`):** Primary page and workspace canvas background.
- **Crisp Receipt White (`#ffffff`):** Primary card, table container, modal dialog, and form input background.
- **Raised Stone (`#efede7`):** Secondary raised controls, inset summary panels, and subtle hover surfaces.
- **Workshop Sidebar Stone (`#f2f0ea`):** Left `248px` desktop workspace navigation rail background.
- **Charcoal Ink (`#18181b`):** Primary headings, body copy, and primary financial/ID values.
- **Graphite Secondary (`#52525b`):** Supporting labels, column headers, and secondary descriptions.
- **Muted Slate (`#71717a`):** Timestamps, helper captions, and outline icon stroke tint.
- **Hairline Border (`rgba(24, 24, 27, 0.08)`):** Standard `1px` edge separating cards, sidebar, header, and table rows (`rgba(24, 24, 27, 0.16)` on focus/hover).
- **Calibrated Workshop Teal (`#0f766e`, hover `#0d5e57`, subtle tint `rgba(15, 118, 110, 0.09)`):** Single primary action accent for primary CTAs, active navigation selection, and focus highlights, paired with `#ffffff` button text.
- **Semantic Status Accents:**
  - Positive Forest (`#15803d`, soft bg `rgba(21, 128, 61, 0.08)`) for verified, accepted, and completed states.
  - Warning Amber (`#b45309`, soft bg `rgba(180, 83, 9, 0.09)`) for pending review and expiring quotes.
  - Danger Crimson (`#dc2626`, soft bg `rgba(220, 38, 38, 0.08)`) for conflicts (`409`), cancellations, and rejections.

## 3. Typography Rules

- **Primary Sans (`Plus Jakarta Sans`):** Used for all UI headings, body copy, labels, and controls in weights `400`, `500`, and `600` maximum (never bold `700`/`800`/`900`). Sentence case everywhere; no negative letter-spacing below `16px`; no italics for emphasis.
- **Technical Monospace (`JetBrains Mono`, `tabular-nums`):** Strictly used for `INR` prices (`numeric(12,2)`), 6-digit Indian PIN codes, `Asia/Kolkata` (`IST`) timestamps, request/booking/invoice IDs, and keyboard shortcut hints (`⌘K`).
- **Copy Discipline:** Plain, factual workshop language with zero exclamation marks, zero marketing hype, zero greeting headlines, and no trailing periods on labels or buttons.

## 4. Component Stylings

- **Elevation & Surfaces:** Flat, tactile ledger hierarchy using `1px` hairlines (`rgba(24, 24, 27, 0.08)`), subtle card shadow (`0 1px 2px rgba(24, 24, 27, 0.04)`), and crisp popover shadow (`0 8px 24px rgba(24, 24, 27, 0.07)`). Strictly zero hue gradients, gradient text, radial glows, or colored shadows.
- **Geometry (Nested Radii):** Cards and outer panels use `12px` corners; buttons, inputs, and `32–36px` tall nav rows use `8px` corners; status tags and shortcut keycaps use `4–6px` corners.
- **Icons & Status Indicators:** `lucide-react` `16px` or `18px` outline icons (`1.5` stroke) exclusively — zero emojis. Statuses appear as crisp `6px` colored dots beside sentence-case text or quiet mono counts rather than glowing badges.
- **State-Changing Actions:** Confirmation dialogs and server-locked loading states on quote acceptance, booking confirmation, cancellation, and KYC approval (no blind optimistic confirmation).

## 5. Layout Principles

- **4px Grid Discipline:** Margins, paddings, and gaps use multiples of `4px` (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96`), with `20–24px` card padding and `24–32px` workspace edge padding.
- **Public Landing & Auth:** Quiet top bar (logo, minimal links, single primary CTA), asymmetric split hero pairing concise copy with a live Quotation & IST Slot Lock preview, and split-screen auth screens with workshop context.
- **App Workspaces:** Full-viewport `248px` desktop sidebar + `56px` top bar (`⌘K` Command Palette + role indicator) + fluid content region up to `1440px` using high-density comparison tables, slide-over inspection drawers (`Sheet`), `react-day-picker` IST calendars, and restrained Recharts charts.
