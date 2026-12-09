import { loadApiEnv } from '@fixloop/config';
import { createLogger } from '@fixloop/logger';
import { createDbClient } from './shared/db/client.js';
import { createValkeyClient } from './shared/valkey.js';
import { createApp } from './app.js';

const env = loadApiEnv();
const logger = createLogger({ name: 'fixloop-api', level: env.LOG_LEVEL });
const { pool, db } = createDbClient(env.DATABASE_URL);
const valkey = createValkeyClient(env.VALKEY_URL);

async function bootstrap() {
  try {
    await valkey.connect();
  } catch (err) {
    logger.warn({ err }, 'Initial Valkey connection failed; health readiness will report degraded');
  }

  const app = createApp({
    env,
    logger,
    pool,
    db,
    valkey,
    authRateLimitMax: env.AUTH_RATE_LIMIT_MAX ?? (env.NODE_ENV === 'production' ? 15 : 300),
  });
  const server = app.listen(env.API_PORT, () => {
    logger.info({ port: env.API_PORT, nodeEnv: env.NODE_ENV }, 'FixLoop API listening');
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Graceful shutdown initiated');
    server.close(async () => {
      await Promise.allSettled([pool.end(), valkey.quit()]);
      logger.info('Shutdown complete');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

void bootstrap();
