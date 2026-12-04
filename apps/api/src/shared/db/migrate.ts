import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function runMigrations() {
  const connectionString =
    process.env.MIGRATION_DATABASE_URL ??
    process.env.DATABASE_URL ??
    'postgresql://fixloop_migrator:fixloop_migrator_dev_pw@127.0.0.1:5433/fixloop_dev';

  const pool = new Pool({ connectionString, max: 2 });
  try {
    await pool.query('CREATE EXTENSION IF NOT EXISTS btree_gist;');
    await pool.query('CREATE EXTENSION IF NOT EXISTS pgcrypto;');
    const db = drizzle(pool);
    const migrationsFolder = path.resolve(__dirname, '../../../drizzle');
    await migrate(db, { migrationsFolder });
    console.log('Drizzle migrations applied successfully.');
  } finally {
    await pool.end();
  }
}

runMigrations().catch((error) => {
  console.error('Migration failed:', error);
  process.exit(1);
});
