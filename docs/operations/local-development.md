# Local Development & Operations Guide

## 1. Prerequisites

- Node.js `>= 22` (verified on `v24.21.0`)
- `pnpm` (`12.15.0`)
- Docker Engine + Docker Compose v2

## 2. First-Time Setup

```bash
cp .env.example .env
pnpm install
pnpm infra:up
pnpm db:migrate
pnpm db:seed
```

## 3. Daily Commands

- `pnpm dev` — Run `apps/web` (`:3000`), `apps/api` (`:4000`), and `apps/worker` concurrently
- `pnpm infra:up` / `pnpm infra:down` — Start/stop PostgreSQL 16, Valkey 8, and Mailpit (`http://localhost:8025`)
- `pnpm db:migrate` — Apply Drizzle SQL migrations via `MIGRATION_DATABASE_URL`
- `pnpm db:reset` — Drop & recreate dev/test schema + re-apply migrations and seeds
- `pnpm contracts:generate` / `pnpm contracts:verify` — Generate/verify `docs/api/openapi.yaml` from Zod schemas
- `pnpm lint` / `pnpm typecheck` / `pnpm format:check` — Static quality & module boundary verification
- `pnpm test:all` — Run unit tests + integration/API tests against real PostgreSQL & Valkey
