# FixLoop Canonical Business Rules, State Machines & Exception Codes

## 1. Orthogonal Actor Lifecycles (ADR-018)

Never collapse security, KYC, setup, and operational availability into one column:

- `users.account_status`: `PENDING_EMAIL_VERIFICATION | ACTIVE | SUSPENDED | DEACTIVATED | DELETION_PENDING | ANONYMIZED`
- `technician_profiles.verification_status` / `organizations.verification_status`: `NOT_SUBMITTED | PENDING | UNDER_REVIEW | APPROVED | REJECTED | REQUIRES_RESUBMISSION | EXPIRED`
- `technician_profiles.onboarding_stage` / `organizations.lifecycle_status`: `REGISTERED | ONBOARDING | ACTIVE | INACTIVE | CLOSURE_PENDING | CLOSED`
- `technician_profiles.operational_status`: `ACTIVE | PAUSED | SUSPENDED`

**Eligibility Rule:** A technician can receive leads or accept bookings ONLY when `account_status = ACTIVE` AND `verification_status = APPROVED` AND `operational_status = ACTIVE` (and if affiliated exclusively with an org, `organization.verification_status = APPROVED` and `lifecycle_status = ACTIVE`).

## 2. Core Transactional State Machines

### 2.1 Repair Request (`repair_requests.status`)

`DRAFT -> SUBMITTED -> MATCHING -> QUOTATION_PENDING -> QUOTATION_ACCEPTED -> BOOKING_CREATED -> CLOSED`

- Terminal exceptions: `CANCELLED` (from `DRAFT`, `SUBMITTED`, `MATCHING`, `QUOTATION_PENDING`), `EXPIRED` (from `MATCHING`, `QUOTATION_PENDING`).

### 2.2 Quotation (`quotations.status`) & Change Orders (`change_orders.status`)

- **Quotations:** `DRAFT -> SUBMITTED -> ACCEPTED | REJECTED | EXPIRED | SUPERSEDED`.
- `ACCEPTED` quotations are immutable (enforced by PostgreSQL `BEFORE UPDATE` trigger blocking financial/line-item mutations). Revisions create a new child record linked via `parent_quotation_id`.
- **Change Orders:** `PROPOSED -> APPROVED | REJECTED | EXPIRED`. Extra chargeable work requires explicit Customer `APPROVED` state.

### 2.3 Unified Booking (`bookings.status` — ADR-017)

- **Entry:**
  - Independent Quote Accepted → `CONFIRMED` directly inside the acceptance ACID transaction (`btree_gist` verified).
  - Provider Org Quote Accepted or Fixed-Price Direct Request → `PENDING_ACCEPTANCE` (awaiting staff assignment / final confirmation within `booking_acceptance_ttl_minutes`).
- **Execution:** `PENDING_ACCEPTANCE -> CONFIRMED -> IN_PROGRESS -> COMPLETION_PENDING -> COMPLETED`
- **Exceptions:** `EXPIRED` (from `PENDING_ACCEPTANCE`), `CANCELLED` (from `PENDING_ACCEPTANCE`, `CONFIRMED`), `NO_SHOW` (from `CONFIRMED`), `FAILED_SERVICE` (from `IN_PROGRESS`).
- **Rescheduling:** Tracked in `booking_reschedule_requests` (`PENDING -> APPROVED | REJECTED | CANCELLED | EXPIRED`); approval atomically re-checks `btree_gist` and appends `booking_events`.
- **Disputes:** `OPENED -> UNDER_REVIEW -> INVESTIGATION -> AWAITING_INFORMATION -> RESOLVED | REJECTED | CLOSED | ESCALATED`. Completely independent of `bookings.status`.

## 3. Deterministic Matching Algorithm (R1)

1. **Hard Filters:** Active user + approved KYC + active operational status + service skill/offering + active PIN/city coverage + not blocked (`user_blocks`) + active quotes `< policy.max_open_quotes_per_technician` + schedule/availability overlaps preferred window.
2. **Ranking:** (1) Exact PIN match over city-wide, (2) Lowest active booking count for target date, (3) Fastest historical median response time, (4) Deterministic `technician_id ASC`.
3. **Auditability:** Persist candidate evaluations and `excluded_reason` codes in `matching_runs` + `matching_candidates`.

## 4. Operational Exception Reason Codes (Sec 23.6)

`OPPORTUNITY_EXPIRED_NO_RESPONSE`, `OPPORTUNITY_DECLINED_CAPACITY`, `OPPORTUNITY_DECLINED_DISTANCE`, `OPPORTUNITY_DECLINED_SCOPE`, `PROVIDER_WITHDREW_STAFFING`, `NO_SHOW_TECHNICIAN`, `NO_SHOW_CUSTOMER`, `FAILED_UNDIAGNOSABLE`, `FAILED_BEYOND_REPAIR`, `PART_UNAVAILABLE_DELAY`, `SCOPE_CHANGE_ADDITIONAL_WORK`, `PROVIDER_DEACTIVATED`, `TECHNICIAN_SUSPENDED`, `DISPUTE_QUALITY`, `DISPUTE_INCOMPLETE`, `DELIVERY_FAILED_EXHAUSTED`, `WORKER_RECOVERY_REPLAY`.

## 5. The 15 Canonical Business Invariants (Sec 5.6)

1. Owner/authorized-only resource access (`ActorContext`).
2. Strict `organization_id` tenant isolation.
3. Only approved, active technicians accept work.
4. At most one active exclusive technician assignment per booking (`booking_assignments` partial unique index).
5. Slot availability revalidated at confirmation (`btree_gist` exclusion constraint).
6. Completed bookings cannot use ordinary cancellation.
7. Accepted quotations are immutable.
8. Chargeable extra work requires explicit customer approval (`change_orders`).
9. Reviews allowed only on eligible `COMPLETED` bookings.
10. One review per eligible booking per reviewer (`UNIQUE (booking_id, reviewer_id)`).
11. Dispute lifecycle is independent of booking status.
12. KYC & verification documents are private and never served from public webroots.
13. Critical state transitions write append-only history/audit records inside the same transaction.
14. Queue/outbox consumers are strictly idempotent (`processed_events`).
15. Future R3 financial ledger entries are append-only (reversals/adjustments only).
