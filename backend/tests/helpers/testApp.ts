import type { Express } from 'express';
import type { Pool } from 'pg';
import { createApp } from '../../src/app';
import { parseConfig, type Config } from '../../src/config';
import { createPool } from '../../src/db/pool';
import { TEST_DATABASE_URL } from './testDatabase';

export function testConfig(env: Record<string, string> = {}): Config {
  return parseConfig({ NODE_ENV: 'test', DATABASE_URL: TEST_DATABASE_URL, ...env });
}

export interface TestContext {
  app: Express;
  pool: Pool;
  config: Config;
}

/** A real app wired to the test database. Call `ctx.pool.end()` in afterAll. */
export function createTestContext(env: Record<string, string> = {}): TestContext {
  const config = testConfig(env);
  const pool = createPool(config.databaseUrl);
  const app = createApp({ config, pool });
  return { app, pool, config };
}
