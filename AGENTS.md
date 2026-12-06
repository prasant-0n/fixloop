# FixLoop Repository Engineering & UI Standards

## Mandatory Rules for Every Change

1. **Architecture:** Preserve modular-monolith boundaries in `apps/api/src/modules/*` (`eslint-plugin-boundaries` fails cross-module internal imports; use `*.facade.ts` or `@fixloop/contracts`).
2. **Backend Correctness:** Keep PostgreSQL as the single source of truth; use `decimal.js` for all INR money calculations (`numeric(12,2)`); enforce `ActorContext` ownership and `organization_id` tenant scoping on every repository query; never trust client totals or auth state.
3. **Mandatory `/unslop` UI Standard:** Every time you create or update UI in `packages/ui` or `apps/web`, follow [docs/design/design-system.md](./docs/design/design-system.md) and the 9-Pass `/unslop` discipline:
   - Use `@fixloop/ui` Radix/CVA primitives, `4px` spacing grid, warm-workshop light neutral ramp (`#f7f6f2` / `#ffffff` / `#efede7`), `#0f766e` single accent, and `1px` hairlines (`rgba(24,24,27,0.08)`).
   - Use `Plus Jakarta Sans` (weights `400–600`, sentence case) + `JetBrains Mono` (`tabular-nums` for INR, PIN codes, IST times, IDs).
   - Use `lucide-react` (`16px`/`18px`, `1.5` stroke) — zero emojis, zero hue gradients, zero glowing shadows, zero greeting headlines or exclamation marks, and zero `transition-all` / `hover:scale` / non-live `animate-pulse`.
   - Never use blind optimistic updates on quote acceptance, booking confirmation, cancellation, or KYC approvals.
4. **Verification Gate:** Run `pnpm format:check && pnpm lint && pnpm build && pnpm typecheck && pnpm contracts:verify && pnpm test:all` before declaring work complete.
