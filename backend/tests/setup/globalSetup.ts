import { Client } from 'pg';
import { runMigrations, runSeeds } from '../../src/db/migrate';
import { createPool } from '../../src/db/pool';
import { TEST_DATABASE_URL } from '../helpers/testDatabase';

/**
 * Runs once before the integration tests: drops and recreates the test database,
 * then applies all migrations and the seed. The dev database is never touched.
 */
export default async function globalSetup(): Promise<void> {
  const target = new URL(TEST_DATABASE_URL);
  const dbName = decodeURIComponent(target.pathname.slice(1));
  if (!/^[a-z0-9_]+_test$/.test(dbName)) {
    throw new Error(`Refusing to recreate "${dbName}": the test database name must end in _test`);
  }

  const adminUrl = new URL(TEST_DATABASE_URL);
  adminUrl.pathname = '/postgres';
  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    await admin.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await admin.end();
  }

  const pool = createPool(TEST_DATABASE_URL);
  const silent = () => undefined;
  try {
    await runMigrations(pool, undefined, silent);
    await runSeeds(pool, undefined, silent);
  } finally {
    await pool.end();
  }
}
