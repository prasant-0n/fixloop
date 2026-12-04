# ADR-017: Unified Quote-Led & Fixed-Price Booking Flows

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0 — Resolves Gap G-02)

## Context

Sections 4.2/5.1 and 4.3/12.8 showed ambiguity over whether accepting a quotation produces a confirmed booking immediately or `PENDING_ACCEPTANCE`.

## Decision

Unify both paths cleanly:

1. **Independent Tech Quote Acceptance:** Creates `bookings` in `CONFIRMED` atomically (verifying slot via `btree_gist`).
2. **Provider Org Quote Acceptance OR Fixed-Price Direct Booking:** Creates `bookings` in `PENDING_ACCEPTANCE` until an eligible staff technician is assigned and confirmed (`POST /bookings/:id/accept`) within SLA.

## Consequences & Security Impact

- Removes redundant technician confirmation steps while supporting multi-staff provider dispatch under one booking state machine.
