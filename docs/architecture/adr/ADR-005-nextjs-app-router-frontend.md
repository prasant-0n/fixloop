# ADR-005: Next.js App Router Frontend Architecture

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0 — Resolves Gap G-04)

## Context

Section 8.2 left React SPA vs Next.js open, while Section 26.1 requires SEO-friendly public service discovery and Section 8.1 defines 5 role surfaces in one web deployable.

## Options Considered

1. **Vite React SPA:** No native SSR for public SEO discovery pages.
2. **Next.js App Router (TypeScript):** Supports SSR/RSC for `(public)` SEO discovery + Client Components with TanStack Query for authenticated `(customer)`, `(technician)`, `(provider)`, `(admin)` route groups, plus `rewrites()` same-origin cookie proxying to `apps/api`.

## Decision

Standardize on **Next.js App Router + TypeScript + Tailwind CSS + shadcn/ui + TanStack Query + React Hook Form + Zod**.

## Consequences & Security Impact

- Same-origin `/api/v1/*` proxy keeps refresh cookies `HttpOnly; SameSite=Lax` across web/API ports; strict CSP protects against XSS.
