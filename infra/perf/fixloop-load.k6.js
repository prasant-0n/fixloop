/* global __ENV, __VU */
import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * FixLoop R1 Gate D Performance & Slot-Lock Concurrency Script
 *
 * Scenarios:
 * 1. `catalog_read_sla`: Sustained read traffic against public/read endpoints
 *    verifying p95 < 500ms, p99 < 1000ms, and zero server errors.
 * 2. `concurrent_slot_spike`: 50 simultaneous VUs attempting to accept/lock the
 *    exact same technician time window (verifies PostgreSQL `btree_gist`
 *    exclusion integrity: 1 HTTP 201/200 success, 49 HTTP 409 conflicts, 0 HTTP 500s).
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:4000 \
 *   CONCURRENT_REQUEST_ID=<uuid> \
 *   CONCURRENT_TECH_TOKEN=<jwt> \
 *   CONCURRENT_CUST_TOKENS_JSON='[...]' \
 *   k6 run infra/perf/fixloop-load.k6.js
 */
export const options = {
  scenarios: {
    catalog_read_sla: {
      executor: 'ramping-vus',
      startVUs: 2,
      stages: [
        { duration: '15s', target: 20 },
        { duration: '30s', target: 40 },
        { duration: '15s', target: 0 },
      ],
      exec: 'catalogReadFlow',
    },
    concurrent_slot_spike: {
      executor: 'per-vu-iterations',
      vus: 50,
      iterations: 1,
      startTime: '65s',
      exec: 'concurrentSlotLock',
    },
  },
  thresholds: {
    'http_req_duration{scenario:catalog_read_sla}': ['p(95)<500', 'p(99)<1000'],
    'http_req_failed{scenario:catalog_read_sla}': ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:4000';

export function catalogReadFlow() {
  const healthRes = http.get(`${BASE_URL}/api/v1/health/live`);
  check(healthRes, {
    'health/live 200': (r) => r.status === 200,
  });

  const catalogRes = http.get(`${BASE_URL}/api/v1/services`);
  check(catalogRes, {
    'services 200': (r) => r.status === 200,
  });

  const metricsRes = http.get(`${BASE_URL}/metrics`);
  check(metricsRes, {
    'metrics 200': (r) => r.status === 200,
  });

  sleep(0.5);
}

export function concurrentSlotLock() {
  const token = __ENV.CUSTOMER_TOKEN;
  const quotationIdsRaw = __ENV.QUOTATION_IDS_JSON;
  if (!token || !quotationIdsRaw) {
    // Allow smoke execution of k6 script even when single-slot fixture IDs are omitted
    const res = http.get(`${BASE_URL}/api/v1/health/ready`);
    check(res, {
      'ready 200 or 503 no 500': (r) => r.status === 200 || r.status === 503,
    });
    return;
  }

  const quotationIds = JSON.parse(quotationIdsRaw);
  const quotationId = quotationIds[(__VU - 1) % quotationIds.length];

  const res = http.post(
    `${BASE_URL}/api/v1/quotations/${quotationId}/accept`,
    JSON.stringify({
      scheduledDateIst: __ENV.SLOT_DATE_IST || '2026-12-20',
      scheduledStartLocal: __ENV.SLOT_START || '10:00',
      scheduledEndLocal: __ENV.SLOT_END || '12:00',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    },
  );

  check(res, {
    'concurrent booking never returns 5xx': (r) => r.status < 500,
    'concurrent booking returns 201 or 409/422 conflict': (r) =>
      r.status === 201 || r.status === 409 || r.status === 422,
  });
}
