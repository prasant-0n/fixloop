#!/usr/bin/env bash
set -euo pipefail

API_URL="${API_URL:-http://127.0.0.1:4000}"
WEB_URL="${WEB_URL:-http://127.0.0.1:3000}"

echo "Checking API liveness at ${API_URL}/api/v1/health/live..."
curl -fsS "${API_URL}/api/v1/health/live" | grep -q '"status":"ok"'

echo "Checking API readiness at ${API_URL}/api/v1/health/ready..."
curl -fsS "${API_URL}/api/v1/health/ready" | grep -q '"status":"ready"'

echo "Checking Prometheus metrics at ${API_URL}/metrics..."
curl -fsS "${API_URL}/metrics" | grep -q 'fixloop_postgres_up 1'

echo "Checking public catalogue services..."
curl -fsS "${API_URL}/api/v1/services" | grep -q '"services"'

echo "Checking Web SSR landing page at ${WEB_URL}/..."
curl -fsS "${WEB_URL}/" | grep -qi 'FixLoop'

echo "All R1 MVP smoke checks passed."
