# ADR-018: Orthogonal Actor Account, Verification & Lifecycle Axes

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0 — Resolves Gap G-03)

## Context

Sections 5.5 and 25 defined overlapping status vocabularies across accounts, KYC verification, onboarding, and org closure.

## Decision

Enforce four separate columns: `users.account_status`, `verification_status` (KYC), `onboarding_stage` / `organizations.lifecycle_status`, and `technician_profiles.operational_status`.

## Consequences & Security Impact

- Suspending a user or revoking KYC immediately blocks matching/booking eligibility without erasing onboarding or organizational history.
