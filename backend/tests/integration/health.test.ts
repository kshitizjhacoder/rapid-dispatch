import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDatabase } from '../helpers/fixtures';
import { createTestContext } from '../helpers/testApp';

const ctx = createTestContext();
beforeAll(() => resetDatabase(ctx.pool));
afterAll(() => ctx.pool.end());

describe('GET /health', () => {
  it('reports the database as up', async () => {
    const res = await request(ctx.app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'up' });
  });
});

describe('unknown routes and bad JSON', () => {
  it('returns 404 ROUTE_NOT_FOUND in the standard error shape', async () => {
    const res = await request(ctx.app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('returns 400 INVALID_JSON for a malformed body', async () => {
    const res = await request(ctx.app)
      .post('/does-not-exist')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});

describe('seeded test database', () => {
  it('has the expected fleet', async () => {
    const { rows } = await ctx.pool.query<{ availability: string; condition: string; count: string }>(
      `SELECT availability, condition, count(*) FROM vehicles GROUP BY 1, 2 ORDER BY 1, 2`,
    );
    expect(rows).toEqual([
      { availability: 'available', condition: 'active', count: '10' },
      { availability: 'available', condition: 'breakdown', count: '2' },
      { availability: 'busy', condition: 'active', count: '40' },
    ]);
  });
});
