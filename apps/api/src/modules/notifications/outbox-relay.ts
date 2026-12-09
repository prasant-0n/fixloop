import { eq, sql } from 'drizzle-orm';
import type { Database } from '../../shared/db/client.js';
import { outboxEvents } from '../../shared/db/schema/index.js';

export interface OutboxRelayPayload {
  id: string;
  eventId: string;
  eventName: string;
  eventVersion: number;
  aggregateType: string;
  aggregateId: string;
  actorId: string | null;
  correlationId: string;
  payload: Record<string, unknown>;
}

export async function relayPendingOutboxEvents(params: {
  db: Database;
  enqueueEvent: (event: OutboxRelayPayload) => Promise<void>;
  batchSize?: number;
}): Promise<number> {
  const limit = Math.min(Math.max(params.batchSize ?? 50, 1), 100);

  return params.db.transaction(async (tx) => {
    const result = await tx.execute(sql`
      SELECT id, event_id, event_name, event_version, aggregate_type, aggregate_id, actor_id, correlation_id, payload
      FROM outbox_events
      WHERE status = 'PENDING' AND available_at <= now()
      ORDER BY created_at ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    `);

    const rows = result.rows as Array<{
      id: string;
      event_id: string;
      event_name: string;
      event_version: number;
      aggregate_type: string;
      aggregate_id: string;
      actor_id: string | null;
      correlation_id: string;
      payload: Record<string, unknown>;
    }>;

    if (rows.length === 0) return 0;

    const now = new Date();
    for (const row of rows) {
      await params.enqueueEvent({
        id: row.id,
        eventId: row.event_id,
        eventName: row.event_name,
        eventVersion: row.event_version,
        aggregateType: row.aggregate_type,
        aggregateId: row.aggregate_id,
        actorId: row.actor_id,
        correlationId: row.correlation_id,
        payload: row.payload,
      });

      await tx
        .update(outboxEvents)
        .set({ status: 'PUBLISHED', publishedAt: now })
        .where(eq(outboxEvents.id, row.id));
    }

    return rows.length;
  });
}
