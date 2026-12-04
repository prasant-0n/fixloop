# ADR-008: Valkey 8 (BSD-3) + BullMQ Background Processing

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0 — Resolves Gap G-05)

## Context

BullMQ requires a Redis-compatible server, while Redis Inc. shifted licensing to RSALv2/SSPLv2. Additionally, BullMQ fails if keys are evicted under LRU memory pressure.

## Options Considered

1. **Proprietary Redis 7.4+:** Source-available license complications.
2. **Valkey 8 (Linux Foundation BSD-3-Clause):** Permissive OSI-approved open source, 100% wire-compatible with `ioredis` and BullMQ.

## Decision

Standardize on **Valkey 8 (`valkey/valkey:8-alpine`)** configured with **`--maxmemory-policy noeviction`** and BullMQ with bounded exponential backoff + jitter.

## Consequences & Security Impact

- Password-authenticated and bound strictly to localhost/private Compose network; never treated as source of truth.
