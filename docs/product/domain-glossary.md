# FixLoop Domain Glossary

- **Actor Context:** Server-verified identity (`userId`, assigned roles, active `organizationIds`, and `requestId`) passed into every service and repository call.
- **Booking:** A scheduled service commitment created either from an accepted quotation or a fixed-price request, protected against double-booking by PostgreSQL temporal exclusion constraints.
- **Change Order:** A formal post-booking scope/price modification proposed by a technician/provider that must be explicitly approved by the customer before becoming valid.
- **Controlled Hybrid (A+C):** FixLoop's marketplace model supporting both independent verified technicians and multi-technician provider organizations under one platform state machine.
- **Customer:** An authenticated user requesting repair/maintenance work at a verified service address.
- **Dispute:** An independent investigation workflow contesting job quality, completion, or no-show outcomes without mutating historical booking records.
- **Matching Run:** A deterministic, auditable evaluation matching a submitted repair request against verified, available, area-compatible professionals.
- **Opportunity:** A repair request lead surfaced to an eligible technician or provider organization (with customer street address masked until booking confirmation).
- **Outbox Event:** A domain event written to PostgreSQL `outbox_events` inside the same ACID transaction as the business mutation for reliable async publication via BullMQ.
- **Provider Organization:** A verified service-provider business entity (`organizations`) managing staff technicians, service offerings, and bookings within strict tenant boundaries.
- **Provider Manager:** An authorized member of a Provider Organization permitted to quote, view org bookings, and assign staff technicians within that organization only.
- **Quotation:** A versioned, itemized estimate (`labour`, `material`, `visit`, `other` in INR) with explicit validity expiry; immutable once `ACCEPTED`.
- **Repair Request:** A customer's structured problem report (category, description, optional photos, address, preferred window) prior to booking confirmation.
- **Service Evidence:** Authenticated work documentation (before/after photos, notes, checksums) attached to job execution, no-show claims, or disputes.
- **Technician:** An individual verified service professional (`technician_profiles`) operating either independently (`provider_org_id = NULL`) or under one or more Provider Organizations.
- **Warranty Snapshot:** Immutable workmanship warranty terms (`duration_days`, `coverage`, `exclusions`, `starts_at`, `ends_at`) copied from `system_policies` when a booking confirms.
