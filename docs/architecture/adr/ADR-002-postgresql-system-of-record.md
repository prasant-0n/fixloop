# ADR-002: PostgreSQL as Authoritative System of Record

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0)

## Context

FixLoop requires ACID transactions, relational foreign keys, temporal exclusion constraints (`btree_gist`), JSONB for versioned policies/outbox, and zero-cost local portability.

## Options Considered

1. **MongoDB / NoSQL:** Weak multi-entity ACID and no native temporal exclusion constraints.
2. **PostgreSQL 16+:** Mature ACID engine, `btree_gist`, partial indexes, `SKIP LOCKED`, open-source PostgreSQL license.

## Decision

Use **PostgreSQL 16+** as the sole authoritative system of record, partitioned into 64 R1 MVP tables followed by R2/R3 migrations.

## Consequences & Security Impact

- Requires separating `fixloop_migrator` (DDL) and `fixloop_app` (DML-only) DB roles.
- Redis/Valkey must never act as primary state.
