const LATENCY_BUCKETS_MS = [10, 25, 50, 100, 250, 500, 1000, 2500] as const;

export class ApiMetricsRecorder {
  private readonly statusCounters = new Map<string, number>();
  private readonly bucketCounts = new Array<number>(LATENCY_BUCKETS_MS.length + 1).fill(0);
  private latencySumMs = 0;
  private latencyTotalCount = 0;

  recordRequest(method: string, statusCode: number, durationMs: number): void {
    const statusClass = `${Math.floor(statusCode / 100)}xx`;
    const key = `${method.toUpperCase()}|${statusClass}`;
    this.statusCounters.set(key, (this.statusCounters.get(key) ?? 0) + 1);

    const safeMs = Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : 0;
    this.latencySumMs += safeMs;
    this.latencyTotalCount += 1;

    let placed = false;
    for (let i = 0; i < LATENCY_BUCKETS_MS.length; i++) {
      if (safeMs <= LATENCY_BUCKETS_MS[i]!) {
        this.bucketCounts[i] = (this.bucketCounts[i] ?? 0) + 1;
        placed = true;
      }
    }
    if (!placed) {
      // Infinity bucket always increments below
    }
    this.bucketCounts[LATENCY_BUCKETS_MS.length] =
      (this.bucketCounts[LATENCY_BUCKETS_MS.length] ?? 0) + 1;
  }

  renderPrometheus(gauges: {
    postgresUp: boolean;
    valkeyUp: boolean;
    outboxPendingCount: number;
    outboxOldestLagSeconds: number;
    failedDeliveriesCount: number;
  }): string {
    const lines: string[] = [
      '# HELP fixloop_postgres_up PostgreSQL connectivity status (1 = up, 0 = down)',
      '# TYPE fixloop_postgres_up gauge',
      `fixloop_postgres_up ${gauges.postgresUp ? 1 : 0}`,
      '# HELP fixloop_valkey_up Valkey connectivity status (1 = up, 0 = down)',
      '# TYPE fixloop_valkey_up gauge',
      `fixloop_valkey_up ${gauges.valkeyUp ? 1 : 0}`,
      '# HELP fixloop_outbox_pending_count Pending transactional outbox events',
      '# TYPE fixloop_outbox_pending_count gauge',
      `fixloop_outbox_pending_count ${gauges.outboxPendingCount}`,
      '# HELP fixloop_outbox_oldest_lag_seconds Age in seconds of oldest pending outbox event',
      '# TYPE fixloop_outbox_oldest_lag_seconds gauge',
      `fixloop_outbox_oldest_lag_seconds ${gauges.outboxOldestLagSeconds.toFixed(2)}`,
      '# HELP fixloop_notification_deliveries_failed_count Failed notification delivery records',
      '# TYPE fixloop_notification_deliveries_failed_count gauge',
      `fixloop_notification_deliveries_failed_count ${gauges.failedDeliveriesCount}`,
      '# HELP fixloop_http_requests_total Total HTTP requests handled by FixLoop API',
      '# TYPE fixloop_http_requests_total counter',
    ];

    for (const [key, count] of this.statusCounters.entries()) {
      const [method, statusClass] = key.split('|');
      lines.push(
        `fixloop_http_requests_total{method="${method}",status_class="${statusClass}"} ${count}`,
      );
    }

    lines.push(
      '# HELP fixloop_http_request_duration_ms HTTP request latency histogram in milliseconds',
      '# TYPE fixloop_http_request_duration_ms histogram',
    );
    for (let i = 0; i < LATENCY_BUCKETS_MS.length; i++) {
      lines.push(
        `fixloop_http_request_duration_ms_bucket{le="${LATENCY_BUCKETS_MS[i]}"} ${this.bucketCounts[i] ?? 0}`,
      );
    }
    lines.push(
      `fixloop_http_request_duration_ms_bucket{le="+Inf"} ${this.bucketCounts[LATENCY_BUCKETS_MS.length] ?? 0}`,
      `fixloop_http_request_duration_ms_sum ${this.latencySumMs.toFixed(2)}`,
      `fixloop_http_request_duration_ms_count ${this.latencyTotalCount}`,
    );

    return `${lines.join('\n')}\n`;
  }
}
