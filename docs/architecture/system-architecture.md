# FixLoop System Architecture (C4 & Modular Monolith)

## 1. Architecture Pattern

FixLoop uses a **Modular Monolith** (`apps/api`) paired with a **Next.js App Router** frontend (`apps/web`), **PostgreSQL 16+** as the single ACID source of truth, **Valkey 8 (BSD-3-Clause)** for BullMQ queues, rate limits, and low-risk catalogue caching, and **LocalDiskStorageAdapter** behind `StoragePort` for private uploads.

## 2. Module Isolation Rules

Domain modules live under `apps/api/src/modules/<domain>/` (`iam`, `users`, `organizations`, `technicians`, `catalogue`, `service-areas`, `scheduling`, `repair-requests`, `matching`, `quotations`, `bookings`, `warranties`, `notifications`, `reviews`, `disputes`, `support`, `trust-safety`, `admin`, `health`).

- **Rule 1:** Modules never import another module's `*.repository.ts` or `*.schema.ts` internals; ESLint `eslint-plugin-boundaries` fails CI on violations.
- **Rule 2:** Cross-module calls go strictly through `<domain>.facade.ts` within a shared `UnitOfWork` (PostgreSQL transaction) or asynchronously via `outbox_events`.

## 3. HTTP Middleware Pipeline

`requestId` -> `helmet` -> `cors` -> `pino-http` -> `json(1mb)` -> `rateLimiter` -> `authenticateJWT` -> `csrfCheck(cookie routes)` -> `idempotencyMiddleware` -> `authorize(permission, scope)` -> `validateRequest(zod)` -> `controller -> service -> repository` -> `globalErrorHandler`.

## 4. Transactional Outbox & Valkey Resilience

- Domain writes + `audit_logs` + `outbox_events` (`status = 'PENDING'`) commit atomically in PostgreSQL.
- `apps/worker` polls `outbox_events` with `FOR UPDATE SKIP LOCKED`, enqueues BullMQ jobs (`jobId = eventId`), and consumers guard idempotency via `processed_events`.
- **Valkey Policy:** Valkey runs with `--maxmemory-policy noeviction` to protect BullMQ queue integrity; cache keys use strict TTLs (`5–30 min`) and fail open to PostgreSQL. Never cache auth decisions, slots, or quotation states.
