# ADR-016: Controlled Hybrid Operating Model & Versioned Policies

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0 — Resolves Gaps G-01, G-10)

## Context

Section 23.1 evaluates Open Quotation (A), Managed Dispatch (B), and Provider-Led (C), while Section 23.2 mandates configurable operating rules.

## Decision

Adopt **Controlled Hybrid (A + C)**: both independent verified technicians and provider organizations receive matched requests and quote; `bookings` explicitly separate `provider_org_id` from `assigned_technician_id`. Store configurable TTLs, limits, and warranty defaults in versioned `system_policies` rows stamped onto new transactions.

## Consequences & Security Impact

- Changing marketplace policies never breaks in-flight bookings; provider managers are strictly scoped to their `organization_id`.
