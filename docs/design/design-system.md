# FixLoop Design System & Mandatory `/unslop` Craft Standard

> All FixLoop UI implementation MUST pass the **9-Pass Unslop Standard** (derived from `unslop` by Damir Sokolovsky, [@heydamir](https://x.com/heydamir), licensed under CC BY 4.0) across every public page, auth screen, and authenticated workspace.

---

## 1. The FixLoop 5-Line Direction (Locked)

- **Product:** A local home-repair marketplace and service operations platform connecting households with verified technicians and repair businesses for transparent INR quotations and conflict-free bookings.
- **Character:** Grounded, calibrated, trustworthy — like a precision workshop dispatch board paired with an itemized service receipt.
- **World:** Warm paper invoices, brass gauges, calibrated steel rules, and workshop ledgers. Surfaces use a warm stone-paper neutral ramp (`#f7f6f2` canvas, `#ffffff` cards, `#efede7` raised controls) with deep charcoal ink (`#18181b`) and calibrated workshop teal (`#0f766e`) used sparingly as the single action accent.
- **Moments:**
  1. _Public Hero:_ Asymmetric split layout featuring a live interactive **Quotation & Slot Lock Preview** (itemized INR figures, `Asia/Kolkata` IST slot reservation, and 30-day warranty snapshot).
  2. _App Workspaces:_ Full-viewport **248px desktop sidebar + 56px header + `Ctrl/Cmd+K` Command Palette + TanStack data tables + slide-over detail drawers (`Sheet`)**.
- **Signature:** Monospace tabular reference strip (`REQ-2041 · INR 1,150.00 · 14:30 IST`) paired with crisp `6px` status dots, `1px` hairline borders (`rgba(24,24,27,0.08)`), and nested border radii.

---

## 2. Tailwind Ecosystem Architecture (`@fixloop/ui`)

Do not install competing full CSS frameworks simultaneously. FixLoop layers compatible Tailwind-native libraries over one shared token ramp in `packages/ui`:

- **Primitives & Variants:** Radix UI (`Dialog`, `Sheet`, `DropdownMenu`, `Tabs`, `Select`, `Checkbox`, `Separator`, `Label`, `Slot`) + `class-variance-authority` (`cva`) + `tailwind-merge`
- **Domain & Feedback Primitives:** `MoneyDisplay`, `StatusDot`, `Stepper`, `OtpInput`, `EmptyState`, `Skeleton` (static, zero `animate-pulse`)
- **Data Grids & Scheduling:** `@tanstack/react-table` (`framed` and `flush` hairline variants) + `Calendar` (`react-day-picker`)
- **Command Palette & Feedback:** `cmdk` + `sonner`
- **Charts (Analytics / Admin):** `recharts` (muted gridlines, mono tabular axes, single accent lead)
- **Icons & Prose:** `lucide-react` (`16px`/`18px`, `1.5` stroke) + `@tailwindcss/typography` + `tw-animate-css`

> **Architectural Anti-Box Rule:** Avoid stacked floating card grids where structure alone separates content. Prefer continuous `1px` hairline grids (`divide-x` / `border-y`), borderless `flush` `DataTable` views inside split panes/drawers, `StatusDot` indicators in tables (reserving `Badge` for top-level state headers/warnings), and a single high-contrast `#141415` proof band on public landing using the `.dark` token ramp.

---

## 3. Mandatory 9-Pass Craft Rules (Apply on Every UI Screen)

1. **Spacing (4px Grid):** Only multiples of `4px` (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96`). Sidebar nav rows `32–36px` tall with `2–4px` gaps; cards `20–24px` padding; page edges `24–32px`. No arbitrary values (`mt-[13px]`).
2. **Color:** Warm workshop paper ramp on light (`#f7f6f2` canvas, `#ffffff` card, `#efede7` raised), three text roles (`#18181b` primary, `#52525b` secondary, `#71717a` muted), hairlines at `8%` primary ink, single accent (`#0f766e`) reaching `>= 4.5:1` contrast. **Forbidden:** hue gradients, gradient text, glowing/colored shadows, radial blobs, neon borders.
3. **Icons:** `lucide-react` exclusively (`16px` or `18px`, `strokeWidth={1.5}`), tinted to secondary/muted text color. **Zero emojis in UI chrome or badges.**
4. **Copy:** Sentence case everywhere, plain factual statements, zero exclamation marks, zero hype words (`seamless`, `supercharge`, `magic`), no greeting headlines (`Welcome back!`), no trailing periods on labels/buttons/headings, no fake numbers.
5. **Typography:** `Plus Jakarta Sans` (weights `400`, `500`, `600` max — never `700`/`800`/`900`) + `JetBrains Mono` (`tabular-nums` for `INR` prices, PINs, timestamps, IDs). Never negative letter-spacing on `<16px` text; no italic for emphasis.
6. **Layout:** Full-viewport app shells (`248px` sidebar + fluid content up to `1440px`, never narrow centered columns); asymmetric split hero on landing; quiet header (logo + minimal links + 1 primary CTA); split-screen auth with product context.
7. **Details (Nested Radius):** Cards `12px`, inputs/buttons/rows `8px`, tags/keycaps `4–6px`. Status counts are quiet mono text or small `6px` status dots, not glowing pills. Stat cards hold numbers and comparison labels without decorative sparklines.
8. **Visuals:** Real coded product moments or purposeful verified assets; zero glowing orbs, floating cubes, or labeled placeholder boxes.
9. **Motion:** Single ease curve `cubic-bezier(0.22, 1, 0.36, 1)`; `120–180ms` feedback, `160–220ms` popovers; explicit `transition-colors` or `transition-[transform,opacity]` (never `transition-all`, never `animate-pulse` on non-live elements, never `hover:scale` on cards).
