#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:-./var/backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"

# pg_dump executes inside fixloop-postgres container where internal port is 5432
PG_URL="${CONTAINER_PG_URL:-postgresql://fixloop_migrator:fixloop_migrator_dev_pw@127.0.0.1:5432/fixloop_dev}"
OUT_FILE="${BACKUP_DIR}/fixloop_${TIMESTAMP}.dump"

echo "Backing up database to ${OUT_FILE}..."
docker exec fixloop-postgres pg_dump "$PG_URL" --format=custom > "$OUT_FILE"
echo "Backup complete: ${OUT_FILE}"
