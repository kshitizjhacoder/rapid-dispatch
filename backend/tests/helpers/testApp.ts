import type { Express } from 'express';
import type { Pool } from 'pg';
import { createApp } from '../../src/app';
import { parseConfig, type Config } from '../../src/config';
import { createPool } from '../../src/db/pool';
import { InMemoryQueue } from '../../src/queue';
import type { SmsSender } from '../../src/services/sms';
import { TEST_DATABASE_URL } from './testDatabase';

export function testConfig(env: Record<string, string> = {}): Config {
  return parseConfig({ NODE_ENV: 'test', DATABASE_URL: TEST_DATABASE_URL, ...env });
}

/** Records SMS instead of sending them, like reading the user's phone. */
export class FakeSmsSender implements SmsSender {
  readonly sent: { phone: string; text: string }[] = [];

  async send(phone: string, text: string): Promise<void> {
    this.sent.push({ phone, text });
  }

  /** The 6-digit code from the latest SMS to this phone. */
  lastCodeFor(phone: string): string {
    const sms = [...this.sent].reverse().find((s) => s.phone === phone);
    const code = sms?.text.match(/\b\d{6}\b/)?.[0];
    if (!code) throw new Error(`No OTP SMS sent to ${phone}`);
    return code;
  }
}

export interface TestContext {
  app: Express;
  pool: Pool;
  config: Config;
  sms: FakeSmsSender;
  /** No consumer is attached; tests subscribe what they need. */
  queue: InMemoryQueue;
}

/** A real app wired to the test database. Call `ctx.pool.end()` in afterAll. */
export function createTestContext(env: Record<string, string> = {}): TestContext {
  const config = testConfig(env);
  const pool = createPool(config.databaseUrl);
  const sms = new FakeSmsSender();
  const queue = new InMemoryQueue({ retryDelayMs: 5 });
  const app = createApp({ config, pool, smsSender: sms, eventQueue: queue });
  return { app, pool, config, sms, queue };
}

let phoneCounter = 0;
/** A fresh, valid, unused phone number per call: +917000000001, +917000000002, ... */
export function uniquePhone(): string {
  phoneCounter += 1;
  return `+917${String(phoneCounter).padStart(9, '0')}`;
}
