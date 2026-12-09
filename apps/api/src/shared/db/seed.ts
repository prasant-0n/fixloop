import { createDbClient } from './client.js';
import { systemSettings } from './schema/index.js';
import { seedCatalogueCatalog } from './seed-catalogue.js';
import { seedRbacCatalog } from './seed-rbac.js';

async function seed() {
  const connectionString =
    process.env.MIGRATION_DATABASE_URL ??
    process.env.DATABASE_URL ??
    'postgresql://fixloop_migrator:fixloop_migrator_dev_pw@127.0.0.1:5433/fixloop_dev';

  const { pool, db } = createDbClient(connectionString);
  try {
    await db
      .insert(systemSettings)
      .values({
        key: 'pilot_config',
        value: {
          country: 'IN',
          currency: 'INR',
          timezone: 'Asia/Kolkata',
          operatingModel: 'CONTROLLED_HYBRID_AC',
          pilotCity: 'Bengaluru',
        },
        description: 'Phase 0 ratified pilot launch configuration',
      })
      .onConflictDoNothing();

    await seedRbacCatalog(db);
    await seedCatalogueCatalog(db);

    console.log('Database seed (pilot_config + RBAC + catalogue catalog) completed idempotently.');
  } finally {
    await pool.end();
  }
}

seed().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
