# Architecture Decision Records (ADRs)

All material architectural decisions for FixLoop follow MADR structure (Context, Options Considered, Decision, Consequences, Security Impact, Date).

| ADR                                                       | Title                                           | Status             |
| --------------------------------------------------------- | ----------------------------------------------- | ------------------ |
| [ADR-001](./ADR-001-modular-monolith.md)                  | Modular Monolith Architecture                   | Accepted (Phase 0) |
| [ADR-002](./ADR-002-postgresql-system-of-record.md)       | PostgreSQL as Authoritative System of Record    | Accepted (Phase 0) |
| [ADR-003](./ADR-003-drizzle-orm-and-explicit-sql.md)      | Drizzle ORM with Explicit SQL Escape Hatch      | Accepted (Phase 0) |
| [ADR-004](./ADR-004-express-typescript-backend.md)        | Node.js LTS + Express + TypeScript Backend      | Accepted (Phase 0) |
| [ADR-005](./ADR-005-nextjs-app-router-frontend.md)        | Next.js App Router Frontend Architecture        | Accepted (Phase 0) |
| [ADR-006](./ADR-006-rbac-plus-resource-scoping.md)        | Hybrid RBAC + Resource/Tenant Authorization     | Accepted (Phase 0) |
| [ADR-007](./ADR-007-shared-db-organization-tenancy.md)    | Shared Database with Organization Scoping       | Accepted (Phase 0) |
| [ADR-008](./ADR-008-valkey-and-bullmq.md)                 | Valkey 8 (BSD-3) + BullMQ Background Processing | Accepted (Phase 0) |
| [ADR-009](./ADR-009-transactional-outbox.md)              | Transactional Outbox Pattern for Event Delivery | Accepted (Phase 0) |
| [ADR-010](./ADR-010-local-storage-port-adapter.md)        | StoragePort with Local Private Disk Adapter     | Accepted (Phase 0) |
| [ADR-011](./ADR-011-jwt-and-rotating-refresh-cookies.md)  | Short-Lived JWT + Rotating Refresh Cookies      | Accepted (Phase 0) |
| [ADR-012](./ADR-012-socketio-gated-to-r2.md)              | Socket.IO Deferred to R2 Messaging/Live Ops     | Accepted (Phase 0) |
| [ADR-013](./ADR-013-zod-to-openapi-contract-first.md)     | Contract-First Versioned REST + Zod-to-OpenAPI  | Accepted (Phase 0) |
| [ADR-014](./ADR-014-decimal-money-and-utc-time.md)        | Decimal Money (INR) & UTC + IANA Time Zones     | Accepted (Phase 0) |
| [ADR-015](./ADR-015-docker-compose-local-first.md)        | Docker Compose Local-First Infrastructure       | Accepted (Phase 0) |
| [ADR-016](./ADR-016-controlled-hybrid-operating-model.md) | Controlled Hybrid (A+C) & Versioned Policies    | Accepted (Phase 0) |
| [ADR-017](./ADR-017-quote-to-booking-convergence.md)      | Unified Quote-Led & Fixed-Price Booking Flows   | Accepted (Phase 0) |
| [ADR-018](./ADR-018-orthogonal-actor-lifecycles.md)       | Orthogonal Actor Account/KYC/Lifecycle Axes     | Accepted (Phase 0) |
| [ADR-019](./ADR-019-btree-gist-booking-concurrency.md)    | PostgreSQL btree_gist Exclusion for Bookings    | Accepted (Phase 0) |
