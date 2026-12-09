# FixLoop Deployment & Rollback Runbook

## Container Packaging Architecture

Production runtime images are multi-stage, non-root (`USER node`) Alpine builds located in `infra/docker/`:

- `infra/docker/api.Dockerfile` — `@fixloop/api` Express REST API (`PORT 4000`, `HEALTHCHECK` on `/api/v1/health/live`, built Drizzle migrations in `./drizzle`)
- `infra/docker/worker.Dockerfile` — Outbox notification & asynchronous delivery worker (`node dist/worker.js`)
- `infra/docker/web.Dockerfile` — `@fixloop/web` Next.js standalone SSR frontend (`PORT 3000`, `HEALTHCHECK` on `/`)

Compose validation and full stack startup:

```bash
docker compose --profile app config --quiet
docker compose --profile app up --build -d
```

## Pre-Deploy Verification Gate

Before tagging a release commit:

```bash
pnpm format:check && pnpm lint && pnpm build && pnpm typecheck && pnpm contracts:verify && pnpm test:all && pnpm test:e2e
```

And execute dependency vulnerability scan:

```bash
pnpm audit --audit-level=high
```

## Zero-Downtime Rollout Checklist

1. **Backup Database First:**
   ```bash
   bash ./infra/scripts/db-backup.sh ./var/backups
   ```
2. **Apply Forward-Compatible Migrations:**
   ```bash
   pnpm --filter @fixloop/api db:migrate
   ```
3. **Build & Deploy Application Services:**
   Ensure strong secrets (`JWT_SIGNING_SECRET`, `REFRESH_TOKEN_HMAC_SECRET`, `DATABASE_URL`, `VALKEY_URL`) are injected from environment/secret store, not development fallbacks.
4. **Post-Deploy Smoke Check (`infra/scripts/smoke-test.sh`):**
   ```bash
   API_URL=http://127.0.0.1:4000 WEB_URL=http://127.0.0.1:3000 bash ./infra/scripts/smoke-test.sh
   ```
   Verifies `/api/v1/health/live`, `/api/v1/health/ready`, `/metrics` (`fixloop_postgres_up 1`), `/api/v1/services`, and web SSR rendering.

## Rollback Procedure

1. **Application Image Rollback:** Re-deploy the previously verified Git tag / container digest (`api`, `worker`, `web`).
2. **Database Schema Caution:** Drizzle migrations are forward-only in production. If a release introduced incompatible schema changes and smoke checks fail, pause traffic, restore the pre-deploy `pg_dump` archive verified via `infra/scripts/db-restore.sh`, and bring up the prior release containers.
3. **Post-Rollback Verification:** Re-run `infra/scripts/smoke-test.sh` and confirm `/metrics` shows `fixloop_postgres_up 1`, `fixloop_valkey_up 1`, and steady HTTP `2xx` responses.
