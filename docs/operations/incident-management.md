# FixLoop Incident Management & Triage Runbook

## Health & Observability Endpoints

- **Liveness:** `GET /api/v1/health/live` (`200` with `{"status":"ok"}` when the Node/Express process is responsive)
- **Readiness:** `GET /api/v1/health/ready` (`200` when PostgreSQL `SELECT 1`, Valkey `PING`, and `outboxLagSeconds <= 60`; returns `503` otherwise)
- **Prometheus Metrics:** `GET /metrics` (`text/plain; version=0.0.4`) exposing:
  - `fixloop_postgres_up`
  - `fixloop_valkey_up`
  - `fixloop_outbox_pending_count`
  - `fixloop_outbox_oldest_lag_seconds`
  - `fixloop_notification_deliveries_failed_count`
  - `fixloop_http_requests_total`
  - `fixloop_http_request_duration_ms` (sum & count)

## Severity Classification & First Response

| Severity  | Criteria                                                                                    | Initial Response                                                                                     |
| --------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **SEV-1** | Readiness failing (`503`), booking/auth unavailable, or active cross-tenant/security breach | Page engineering lead immediately; halt deploys; run `smoke-test.sh` and inspect API/PostgreSQL logs |
| **SEV-2** | Outbox lag `> 60s`, notification failures spiking, or elevated `5xx` rate                   | Check `worker` container health, `SMTP` / Valkey connectivity, and `notification_deliveries` errors  |
| **SEV-3** | Non-critical UI defect, single-user verification issue, or slow non-blocking query          | Triage via `/admin/exceptions` and GitHub issue queue                                                |

## Common Failure Triage

### 1. Readiness `503` (`outboxLagSeconds > 60` or DB/Valkey down)

1. Inspect `curl -sS http://127.0.0.1:4000/api/v1/health/ready` to identify which check failed (`postgres`, `valkey`, or `outboxLagSeconds`).
2. Verify container states (`docker compose ps`) and restart `worker` if outbox polling stalled.
3. Inspect failed rows in `outbox_events` and `notification_deliveries`.

### 2. Booking Double-Slot Contention (`409 BOOKING_SLOT_CONFLICT`)

- HTTP `409` under concurrent booking requests indicates expected protection by PostgreSQL `btree_gist` exclusion constraints (`no overlapping confirmed slot per technician`). Zero HTTP `500` responses should occur.

### 3. Elevated `429` Rate Limit Responses

- Authentication endpoints default to `15` requests/minute in production (`AUTH_RATE_LIMIT_MAX`), backed by Valkey rate-limiter store. General `/api` traffic limits to `300` requests/minute per IP.
- If legitimate office NAT/proxy traffic is impacted, verify reverse-proxy `X-Forwarded-For` preservation (`trust proxy = 1` in Express).

### 4. Security Incident / Token Rotation

1. Rotate `JWT_SIGNING_SECRET` and `REFRESH_TOKEN_HMAC_SECRET` in secrets manager (invalidates active sessions/refresh cookies).
2. Review `audit_logs` via `/admin/audit-log` or PostgreSQL for anomalous actor IDs and IP hashes.
3. Preserve database dump and container logs before remediation changes.
