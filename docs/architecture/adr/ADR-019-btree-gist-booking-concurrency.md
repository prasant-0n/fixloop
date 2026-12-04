# ADR-019: PostgreSQL btree_gist Exclusion for Booking Concurrency

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0 — Resolves Gap G-07)

## Context

Application-level `SELECT` checks alone suffer TOCTOU race conditions under parallel booking acceptance or reschedule requests.

## Decision

Enable PostgreSQL `btree_gist` and enforce `EXCLUDE USING gist (assigned_technician_id WITH =, tstzrange(scheduled_start_at, scheduled_end_at, '[)') WITH &&) WHERE (assigned_technician_id IS NOT NULL AND status IN ('CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING'))`, paired with canonical `FOR UPDATE` lock ordering and `Idempotency-Key` middleware.

## Consequences & Security Impact

- Makes double-booking physically impossible at the database level; concurrent collisions fail deterministically with SQLSTATE `23P01` mapped to HTTP `409 BOOKING_SLOT_CONFLICT`.
