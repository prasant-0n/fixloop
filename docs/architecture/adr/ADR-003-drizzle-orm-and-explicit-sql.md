# ADR-003: Drizzle ORM with Explicit SQL Escape Hatch

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0)

## Context

We need strict TypeScript schema typing, versioned SQL migrations, and clean access to PostgreSQL-specific primitives (`btree_gist`, `FOR UPDATE SKIP LOCKED`, triggers).

## Options Considered

1. **Prisma:** Heavy binary engine; weaker ergonomics for custom `EXCLUDE USING gist` & raw locking SQL.
2. **Raw `pg` only:** Verbose boilerplate for CRUD & DTO mapping.
3. **Drizzle ORM + Explicit SQL:** Lightweight, zero-binary SQL-first TypeScript ORM with native `sql` template tag and clean `drizzle-kit` SQL migrations.

## Decision

Use **Drizzle ORM** for typed schemas/queries and versioned SQL migrations, using explicit SQL for locks, exclusion constraints, and immutability triggers.

## Consequences & Security Impact

- All queries remain parameterized by default, eliminating SQL injection risk when paired with Zod input validation.
