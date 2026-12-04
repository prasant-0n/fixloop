#!/usr/bin/env bash
set -euo pipefail

echo "Resetting fixloop_dev and fixloop_test databases..."
docker exec fixloop-postgres psql -U fixloop_migrator -d postgres -c "DROP DATABASE IF EXISTS fixloop_dev WITH (FORCE);"
docker exec fixloop-postgres psql -U fixloop_migrator -d postgres -c "DROP DATABASE IF EXISTS fixloop_test WITH (FORCE);"
docker exec fixloop-postgres psql -U fixloop_migrator -d postgres -c "CREATE DATABASE fixloop_dev OWNER fixloop_migrator;"
docker exec fixloop-postgres psql -U fixloop_migrator -d postgres -c "CREATE DATABASE fixloop_test OWNER fixloop_migrator;"
docker exec -i fixloop-postgres psql -U fixloop_migrator -d fixloop_dev < ./infra/postgres/init.sql
echo "Database reset complete."
