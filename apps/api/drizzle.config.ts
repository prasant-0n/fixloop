import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/shared/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url:
      process.env.MIGRATION_DATABASE_URL ??
      process.env.DATABASE_URL ??
      'postgresql://fixloop_migrator:fixloop_migrator_dev_pw@127.0.0.1:5433/fixloop_dev',
  },
  verbose: true,
  strict: true,
});
