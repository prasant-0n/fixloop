-- Initialize least-privilege runtime role, isolated test database, and required extensions

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'fixloop_app') THEN
    CREATE ROLE fixloop_app WITH LOGIN PASSWORD 'fixloop_app_dev_pw';
  END IF;
END
$$;

-- Create isolated test database for integration/concurrency tests
SELECT 'CREATE DATABASE fixloop_test OWNER fixloop_migrator'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'fixloop_test')\gexec

\c fixloop_dev
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

GRANT CONNECT ON DATABASE fixloop_dev TO fixloop_app;
GRANT USAGE ON SCHEMA public TO fixloop_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fixloop_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fixloop_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fixloop_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO fixloop_app;

\c fixloop_test
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

GRANT CONNECT ON DATABASE fixloop_test TO fixloop_app;
GRANT USAGE ON SCHEMA public TO fixloop_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fixloop_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fixloop_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fixloop_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO fixloop_app;
