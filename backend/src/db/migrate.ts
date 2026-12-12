import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Pool, PoolClient } from 'pg';

// backend/db/... (same relative path from src/db and dist/db)
export const MIGRATIONS_DIR = path.resolve(__dirname, '../../db/migrations');
export const SEEDS_DIR = path.resolve(__dirname, '../../db/seeds');

// Arbitrary constant: only one migrate/seed run at a time (e.g. two API containers starting together).
const ADVISORY_LOCK_ID = 727_001;

type Log = (message: string) => void;

async function sqlFiles(dir: string): Promise<string[]> {
  return (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
}

async function withMigrationLock<T>(pool: Pool, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK_ID]);
    return await fn(client);
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK_ID]).catch(() => undefined);
    client.release();
  }
}

/**
 * Applies every db/migrations/*.sql file not yet recorded in schema_migrations, in file-name order.
 * Each file runs in its own transaction together with its schema_migrations row,
 * so a failed migration leaves nothing half-applied.
 */
export async function runMigrations(pool: Pool, dir = MIGRATIONS_DIR, log: Log = console.log): Promise<string[]> {
  return withMigrationLock(pool, async (client) => {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name       text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map((r) => r.name));

    const newlyApplied: string[] = [];
    for (const file of await sqlFiles(dir)) {
      if (applied.has(file)) continue;
      const sql = await readFile(path.join(dir, file), 'utf8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw new Error(`Migration ${file} failed: ${(err as Error).message}`, { cause: err });
      }
      log(`migration applied: ${file}`);
      newlyApplied.push(file);
    }
    if (newlyApplied.length === 0) log('migrations: already up to date');
    return newlyApplied;
  });
}

/**
 * Runs db/seeds/*.sql, but only on an empty database (no users yet), so restarting
 * the API never duplicates or overwrites data. Each seed file manages its own transaction.
 */
export async function runSeeds(pool: Pool, dir = SEEDS_DIR, log: Log = console.log): Promise<boolean> {
  return withMigrationLock(pool, async (client) => {
    const { rows } = await client.query<{ has_users: boolean }>('SELECT EXISTS (SELECT 1 FROM users) AS has_users');
    if (rows[0]?.has_users) {
      log('seed: skipped (database already has data)');
      return false;
    }
    for (const file of await sqlFiles(dir)) {
      await client.query(await readFile(path.join(dir, file), 'utf8'));
      log(`seed applied: ${file}`);
    }
    return true;
  });
}
