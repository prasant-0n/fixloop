# ADR-007: Shared PostgreSQL Database with Organization Scoping

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0)

## Context

Service Provider Organizations require tenant isolation while keeping local Docker resources minimal and supporting cross-org marketplace search/admin oversight.

## Options Considered

1. **Database/Schema-per-Tenant:** Prohibitive migration & pooling overhead for hundreds of small Indian repair shops.
2. **Shared Schema + `organization_id` Scoping:** Single migration path, fast marketplace discovery, enforced in repository queries and tested in CI.

## Decision

Use **Shared PostgreSQL Schema with Mandatory `organization_id` Scoping** on all org-owned tables and queries.

## Consequences & Security Impact

- Every org repository method must require `ActorContext.orgIds` verification; cross-org tests run on every PR.
