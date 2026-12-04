# ADR-015: Docker Compose Local-First Infrastructure

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0)

## Context

FixLoop requires zero mandatory paid services and reproducible builds on modest developer machines (8–16 GB RAM).

## Decision

Use **Docker Compose** (`postgres:16-alpine`, `valkey/valkey:8-alpine`, `mailpit`) with explicit memory limits, persistent named volumes, optional `--profile security` (ClamAV), and multi-stage non-root production Dockerfiles.

## Consequences & Security Impact

- Containers run as non-root `USER node`, no `.env` secrets baked into image layers, and `valkey` bound locally.
