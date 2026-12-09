import type { Pool } from 'pg';
import type { Redis } from 'ioredis';
import type { ApiMetricsRecorder } from './metrics.js';

export interface ReadinessResult {
  status: 'ready' | 'degraded';
  checks: {
    postgres: 'up' | 'down';
    valkey: 'up' | 'down';
    outboxLagSeconds: number;
  };
  timestamp: string;
}

export class HealthService {
  constructor(
    private readonly pool: Pick<Pool, 'query'>,
    private readonly valkey: Pick<Redis, 'ping'>,
    private readonly metricsRecorder?: ApiMetricsRecorder,
  ) {}

  getLiveness() {
    return {
      status: 'ok' as const,
      service: 'fixloop-api',
      timestamp: new Date().toISOString(),
    };
  }

  async checkReadiness(): Promise<ReadinessResult> {
    const pgUp = await this.checkPostgres();
    const valkeyUp = await this.checkValkey();
    const outboxStats = pgUp
      ? await this.readOutboxStats()
      : { pendingCount: 0, lagSeconds: 0, failedDeliveriesCount: 0 };

    const lagHealthy = outboxStats.lagSeconds <= 60;

    return {
      status: pgUp && valkeyUp && lagHealthy ? 'ready' : 'degraded',
      checks: {
        postgres: pgUp ? 'up' : 'down',
        valkey: valkeyUp ? 'up' : 'down',
        outboxLagSeconds: outboxStats.lagSeconds,
      },
      timestamp: new Date().toISOString(),
    };
  }

  async renderMetricsText(): Promise<string> {
    const pgUp = await this.checkPostgres();
    const valkeyUp = await this.checkValkey();
    const stats = pgUp
      ? await this.readOutboxStats()
      : { pendingCount: 0, lagSeconds: 0, failedDeliveriesCount: 0 };

    return (
      this.metricsRecorder?.renderPrometheus({
        postgresUp: pgUp,
        valkeyUp,
        outboxPendingCount: stats.pendingCount,
        outboxOldestLagSeconds: stats.lagSeconds,
        failedDeliveriesCount: stats.failedDeliveriesCount,
      }) ?? ''
    );
  }

  private async checkPostgres(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  private async checkValkey(): Promise<boolean> {
    try {
      const pong = await this.valkey.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }

  private async readOutboxStats(): Promise<{
    pendingCount: number;
    lagSeconds: number;
    failedDeliveriesCount: number;
  }> {
    try {
      const res = await this.pool.query<{
        pending_count: number;
        lag_seconds: number;
      }>(
        `SELECT count(*)::int AS pending_count, coalesce(EXTRACT(EPOCH FROM (now() - min(created_at)))::float, 0) AS lag_seconds FROM outbox_events WHERE status = 'PENDING'`,
      );
      const delRes = await this.pool.query<{ failed_count: number }>(
        `SELECT count(*)::int AS failed_count FROM notification_deliveries WHERE status = 'FAILED'`,
      );
      const row = res?.rows?.[0];
      const delRow = delRes?.rows?.[0];
      return {
        pendingCount: Number(row?.pending_count ?? 0),
        lagSeconds: Number(row?.lag_seconds ?? 0),
        failedDeliveriesCount: Number(delRow?.failed_count ?? 0),
      };
    } catch {
      return { pendingCount: 0, lagSeconds: 0, failedDeliveriesCount: 0 };
    }
  }
}
