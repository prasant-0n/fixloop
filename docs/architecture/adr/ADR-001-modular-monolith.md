# ADR-001: Modular Monolith Architecture

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0)

## Context

FixLoop spans ~18 functional domains with strict transactional boundaries (quotations, bookings, outbox, audit logs) and targets zero-cost solo/small-team delivery.

## Options Considered

1. **Microservices:** Independent services per domain with distributed sagas/RPC. Rejected: high operational overhead, distributed transaction fragility, excessive CI/local RAM cost.
2. **Unstructured Monolith:** Shared controllers/models across folders. Rejected: tight coupling prevents future extraction and causes cross-domain bugs.
3. **Modular Monolith:** Single deployable API + worker sharing PostgreSQL transactions, with strict ESLint-enforced domain modules communicating via `*.facade.ts` and `outbox_events`.

## Decision

Adopt a **Modular Monolith** (`apps/api`) enforced by `eslint-plugin-boundaries`.

## Consequences & Security Impact

- Single ACID transactions preserve invariants across requests, quotes, bookings, and audit logs.
- Least-privilege authorization and `ActorContext` boundaries remain explicit inside `*.policy.ts` and `*.repository.ts`.
- Revisit only if measured team scaling or independent compute profiles warrant extracting a module.
