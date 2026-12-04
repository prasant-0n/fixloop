#!/usr/bin/env bash
set -euo pipefail

DUMP_FILE="${1:-}"
TARGET_DB="${2:-fixloop_restore_verify}"

if [[ -z "$DUMP_FILE" || ! -f "$DUMP_FILE" ]]; then
  echo "Usage: $0 <path-to-custom-dump> [target_db]"
  exit 1
fi

echo "Recreating verification database ${TARGET_DB}..."
docker exec fixloop-postgres psql -U fixloop_migrator -d postgres -c "DROP DATABASE IF EXISTS \"${TARGET_DB}\";"
docker exec fixloop-postgres psql -U fixloop_migrator -d postgres -c "CREATE DATABASE \"${TARGET_DB}\" OWNER fixloop_migrator;"
docker exec fixloop-postgres psql -U fixloop_migrator -d "${TARGET_DB}" -c "CREATE EXTENSION IF NOT EXISTS btree_gist;"

echo "Restoring ${DUMP_FILE} into ${TARGET_DB}..."
docker exec -i fixloop-postgres pg_restore -U fixloop_migrator -d "${TARGET_DB}" --no-owner < "$DUMP_FILE"
echo "Restore verification passed for ${TARGET_DB}."
