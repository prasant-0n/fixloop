import { loadApiEnv } from '@fixloop/config';
import { createLogger } from '@fixloop/logger';
import { Queue, Worker } from 'bullmq';
import { OutboxConsumerService } from './modules/notifications/outbox-consumer.js';
import {
  relayPendingOutboxEvents,
  type OutboxRelayPayload,
} from './modules/notifications/outbox-relay.js';
import { QuotationsRepository } from './modules/quotations/quotations.repository.js';
import { createDbClient } from './shared/db/client.js';
import { ConsoleEmailAdapter, SmtpEmailAdapter } from './shared/notifications/email.port.js';
import { createValkeyClient } from './shared/valkey.js';

const env = loadApiEnv();
const logger = createLogger({ name: 'fixloop-worker', level: env.LOG_LEVEL });
const { db, pool } = createDbClient(env.DATABASE_URL);
const connection = createValkeyClient(env.VALKEY_URL);

async function bootstrapWorker() {
  await connection.connect();

  const emailPort =
    env.EMAIL_ADAPTER === 'smtp'
      ? new SmtpEmailAdapter(
          { host: env.SMTP_HOST, port: env.SMTP_PORT, from: env.SMTP_FROM },
          logger,
        )
      : new ConsoleEmailAdapter(logger);

  const outboxQueue = new Queue<OutboxRelayPayload>('fixloop-events', { connection });
  const consumer = new OutboxConsumerService(db, emailPort, logger);
  const quotationsRepo = new QuotationsRepository(db);

  const notificationsWorker = new Worker<OutboxRelayPayload>(
    'fixloop-events',
    async (job) => {
      await consumer.processEvent(job.data);
      logger.info({ jobId: job.id, eventName: job.data.eventName }, 'Processed outbox event job');
    },
    {
      connection,
      concurrency: 5,
    },
  );

  notificationsWorker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err }, 'Worker job failed');
  });

  const relayInterval = setInterval(() => {
    void relayPendingOutboxEvents({
      db,
      enqueueEvent: async (evt) => {
        await outboxQueue.add(evt.eventName, evt, {
          jobId: evt.eventId,
          attempts: 5,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnFail: false,
          removeOnComplete: { count: 200 },
        });
      },
    }).catch((err) => logger.error({ err }, 'Outbox relay cycle failed'));
  }, 2000);

  const expiryInterval = setInterval(() => {
    void quotationsRepo
      .expireStaleQuotesAndChangeOrders()
      .catch((err) => logger.error({ err }, 'Expiry sweep failed'));
  }, 60_000);

  logger.info('FixLoop BullMQ worker & transactional outbox relay started');

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Worker graceful shutdown initiated');
    clearInterval(relayInterval);
    clearInterval(expiryInterval);
    await notificationsWorker.close();
    await outboxQueue.close();
    await Promise.allSettled([pool.end(), connection.quit()]);
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

void bootstrapWorker();
