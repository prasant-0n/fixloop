# FixLoop Information Architecture, Design System & Gate-C UX Baseline

## 1. Application Surfaces (Next.js App Router)

1. `(public)`: Landing page, service category discovery, PIN/city coverage check, approved technician public profile, `/privacy`, `/terms`, `/grievance`.
2. `(auth)`: Login, Customer/Technician/Provider registration, Email & Phone verification, Password reset.
3. `(customer)`: Dashboard, 4-step Create Request wizard, Request detail & side-by-side Quote Comparison, Booking timeline & Change Order approvals, Saved addresses, Support & Disputes.
4. `(technician)`: Onboarding & KYC document submission, Skills & PIN-area editor, Weekly schedule & holiday exceptions, Opportunity Inbox (masked addresses), Quote builder, Active Job execution & before/after evidence capture.
5. `(provider)`: Organization onboarding, Staff directory & single-use invitations, Org service offerings & coverage, Staff Assignment Board, Org booking operations.
6. `(admin)`: Pending KYC verification queue, Ops exception queues (unassigned, overdue completion, no-shows, failed BullMQ jobs), Disputes & Support desk, User/Org moderation, Policy settings & Audit Log viewer.

## 2. Gate-C Core User Flows to Design Before Page Implementation (Sec 8.4)

1. Registration & role-specific onboarding checklist
2. Customer 4-step Repair Request wizard (Category -> Details/Photos -> Address/PIN validation -> Preferred Window)
3. Technician KYC submission & resubmission flow
4. Technician weekly availability & holiday block editor
5. Quotation comparison table & irreversible acceptance confirmation modal
6. Booking confirmation & mutual reschedule proposal modal
7. Live Job Timeline (Start -> Change Order approval -> After-photos -> Completion confirmation)
8. Dispute opening & evidence submission
9. Support ticket creation & thread view (internal notes excluded for non-staff)
10. Provider Manager staff assignment board
11. Admin KYC decision modal (approve/reject/resubmit with mandatory reason) & Ops exception queue

## 3. Design Tokens & Accessibility (WCAG 2.2 AA)

- **Tokens (`packages/ui`):** Semantic tokens (`--bg-canvas`, `--bg-surface`, `--text-primary`, `--border-subtle`, `--status-confirmed`, `--status-warning`, `--status-danger`).
- **A11y Standards:** Skip-to-content link, semantic landmarks (`header`, `nav`, `main`), keyboard-accessible Radix dialogs/calendars, `aria-live="polite"` status updates, >= 4.5:1 contrast, visible focus rings, `prefers-reduced-motion`, automated `@axe-core/playwright` check in E2E.
- **No Blind Optimistic Transitions:** Disable submit buttons and show deterministic loading states during quote acceptance, booking confirmation, and KYC decisions; surface clean `409` conflict recovery prompts.
