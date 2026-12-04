import { loadApiEnv } from '@fixloop/config';
import { createLogger } from '@fixloop/logger';
import { Worker } from 'bullmq';
import { createDbClient } from './shared/db/client.js';
import { createValkeyClient } from './shared/valkey.js';

const env = loadApiEnv();
const logger = createLogger({ name: 'fixloop-worker', level: env.LOG_LEVEL });
const { pool } = createDbClient(env.DATABASE_URL);
const connection = createValkeyClient(env.VALKEY_URL);

async function bootstrapWorker() {
  await connection.connect();

  const notificationsWorker = new Worker(
    'fixloop-events',
    async (job) => {
      logger.info({ jobId: job.id, name: job.name }, 'Processed outbox event job');
    },
    {
      connection,
      concurrency: 5,
    },
  );

  notificationsWorker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err }, 'Worker job failed');
  });

  logger.info('FixLoop BullMQ worker started');

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Worker graceful shutdown initiated');
    await notificationsWorker.close();
    await Promise.allSettled([pool.end(), connection.quit()]);
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

void bootstrapWorker();
