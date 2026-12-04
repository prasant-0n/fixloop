# ADR-004: Node.js LTS + Express + TypeScript Backend

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0)

## Context

Backend requires unified TypeScript contracts with the Next.js frontend, deterministic middleware ordering, BullMQ worker support, and mature security middleware (`helmet`, `cors`).

## Options Considered

1. **NestJS:** Heavy DI/decorator ceremony discouraged by Sec 7.3 ("Avoid unnecessary abstraction").
2. **Express + TypeScript:** Explicit functional/class module wiring, transparent middleware pipeline, minimal overhead.

## Decision

Use **Node.js LTS + Express + TypeScript (strict mode)** with explicit controller/service/repository/policy layering.

## Consequences & Security Impact

- Centralized error middleware prevents unhandled rejections or production stack-trace leakage.
