# ADR-013: Contract-First Versioned REST + Zod-to-OpenAPI

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0 — Resolves Gap G-08)

## Context

Frontend (`apps/web`), Backend (`apps/api`), and `docs/api/openapi.yaml` must never drift across 60+ endpoints.

## Decision

Define all request, response, error-code, and event schemas once in **`packages/contracts`** using Zod + `@asteasolutions/zod-to-openapi`, auto-generating `docs/api/openapi.yaml` and verifying zero drift in CI (`pnpm contracts:verify`).

## Consequences & Security Impact

- Every endpoint receives automatic strict input validation and uniform envelope responses (`/api/v1`).
