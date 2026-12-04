# ADR-014: Decimal-Safe Money (INR) & UTC + IANA Time Zones

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0)

## Context

Quotation totals and future ledger calculations cannot suffer IEEE-754 floating-point rounding drift, and Indian appointment slots must interpret DST-free IST (`Asia/Kolkata`) cleanly.

## Decision

Persist monetary values as PostgreSQL `numeric(12, 2)` paired with explicit `currency = 'INR'`, perform server math exclusively with **`decimal.js`**, persist all instants as `timestamptz` (UTC), and store `service_timezone` (`Asia/Kolkata`).

## Consequences & Security Impact

- Server always recomputes quotation line totals regardless of client-submitted totals.
