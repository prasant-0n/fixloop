import type { Pool } from 'pg';
import type { Redis } from 'ioredis';

export interface ReadinessResult {
  status: 'ready' | 'degraded';
  checks: {
    postgres: 'up' | 'down';
    valkey: 'up' | 'down';
  };
  timestamp: string;
}

export class HealthService {
  constructor(
    private readonly pool: Pick<Pool, 'query'>,
    private readonly valkey: Pick<Redis, 'ping'>,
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

    return {
      status: pgUp && valkeyUp ? 'ready' : 'degraded',
      checks: {
        postgres: pgUp ? 'up' : 'down',
        valkey: valkeyUp ? 'up' : 'down',
      },
      timestamp: new Date().toISOString(),
    };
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
}
