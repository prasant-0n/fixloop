# ADR-009: Transactional Outbox Pattern for Event Delivery

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0)

## Context

Publishing directly to BullMQ inside HTTP handlers risks dual-write inconsistency (DB commits while Valkey fails, or job fires before DB rollback).

## Options Considered

1. **Direct Queue Push:** Unsafe dual-write window.
2. **Kafka / Debezium CDC:** Excessive operational footprint for R1 MVP.
3. **PostgreSQL Transactional Outbox (`outbox_events`) + `SKIP LOCKED` Relay:** Simple, zero extra infra, 100% atomic with business commits.

## Decision

Persist domain events in **`outbox_events`** within the business `UnitOfWork` transaction; relay via `apps/worker` using `FOR UPDATE SKIP LOCKED` and enforce consumer idempotency via `processed_events`.

## Consequences & Security Impact

- Guarantees zero silent notification/expiry loss even across Valkey restarts (`FLUSHALL` recovery verified).
