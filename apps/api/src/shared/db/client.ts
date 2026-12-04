import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema.js';

export type Database = ReturnType<typeof createDbClient>['db'];

export function createDbClient(connectionString: string) {
  const pool = new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    options: '-c statement_timeout=10000 -c idle_in_transaction_session_timeout=15000',
  });

  const db = drizzle(pool, { schema });
  return { pool, db };
}
