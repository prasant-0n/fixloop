# FixLoop PostgreSQL Backup & Restore Runbook

## Scope & Targets

- **Primary Database:** PostgreSQL 16 (`fixloop-postgres` container in Compose, database `fixloop_dev` / production database pointed to by `DATABASE_URL`)
- **Required Extensions:** `btree_gist` (mandatory for slot-exclusion constraints on `booking_assignments` and `technician_blackouts`)
- **Storage Media:** Uploaded verification documents and service evidence live under `STORAGE_ROOT_DIR` (`/var/fixloop/uploads` in containers)

## Backup Procedure (`infra/scripts/db-backup.sh`)

Run an online consistent custom-format `pg_dump` snapshot:

```bash
bash ./infra/scripts/db-backup.sh ./var/backups
```

- Output format: PostgreSQL custom archive (`--format=custom`) named `fixloop_<UTC_TIMESTAMP>.dump`.
- Override `CONTAINER_PG_URL` when backing up non-default credentials or databases.
- Retain backup artifacts off-host in encrypted object storage and verify SHA-256 digests before upload.

## Isolated Restore Verification Drill (`infra/scripts/db-restore.sh`)

Restore into a separate verification database (`fixloop_restore_verify` by default) without impacting the active primary database:

```bash
bash ./infra/scripts/db-restore.sh ./var/backups/fixloop_<TIMESTAMP>.dump fixloop_restore_verify
```

The script performs:

1. Drops and recreates `fixloop_restore_verify` owned by `fixloop_migrator`.
2. Creates the `btree_gist` extension before restore.
3. Executes `pg_restore --no-owner` from the custom dump.

Post-restore validation checks:

```bash
docker exec fixloop-postgres psql -U fixloop_migrator -d fixloop_restore_verify \
  -c "SELECT count(*) AS users FROM users; SELECT count(*) AS bookings FROM bookings; SELECT count(*) AS outbox FROM outbox_events;"
```

## Recovery Point & Recovery Time Procedures

1. **Before Restoring Live Traffic:** Set API maintenance mode / stop `api` and `worker` containers so outbox consumers and booking writes pause cleanly.
2. **Restore Primary:** Point `db-restore.sh` to the clean recovery database name, validate row counts and `audit_logs` integrity, and swap `DATABASE_URL` or rename databases cleanly.
3. **Resume & Verify:** Start `api` and `worker`, verify `GET /api/v1/health/ready` returns `200`, and monitor `/metrics` (`fixloop_outbox_pending_count`, `fixloop_outbox_oldest_lag_seconds`).
