import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { bearer, resetDatabase, SEED } from '../helpers/fixtures';
import { createTestContext } from '../helpers/testApp';

const ctx = createTestContext();
const ADMIN = bearer(ctx.config.jwt.secret, SEED.adminId, 'admin');
const USER1 = bearer(ctx.config.jwt.secret, SEED.userId(1), 'user');

beforeEach(() => resetDatabase(ctx.pool));
afterAll(() => ctx.pool.end());

describe('GET /vehicles and /ambulances', () => {
  it('lists the whole fleet with map status, driver and counts', async () => {
    const res = await request(ctx.app).get('/vehicles').set('Authorization', ADMIN);
    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({ total: 52, available: 10, busy: 40, breakdown: 2 });

    const byNumber = Object.fromEntries(res.body.data.map((v: { registrationNumber: string }) => [v.registrationNumber, v]));
    expect(byNumber.TS09EA1001).toMatchObject({
      mapStatus: 'busy',
      dispatchable: false,
      activeBookingId: SEED.bookingId(1),
      driver: { id: SEED.driverId(1), name: 'Ravi Kumar' },
      odometerKm: expect.any(Number),
    });
    expect(byNumber.TS09EA1041).toMatchObject({ mapStatus: 'available', dispatchable: true, activeBookingId: null });
    expect(byNumber.TS09EA1052).toMatchObject({ mapStatus: 'breakdown', dispatchable: false });
  });

  it('/ambulances returns the same as /vehicles', async () => {
    const [a, b] = await Promise.all([
      request(ctx.app).get('/ambulances').set('Authorization', ADMIN),
      request(ctx.app).get('/vehicles').set('Authorization', ADMIN),
    ]);
    expect(a.status).toBe(200);
    expect(a.body).toEqual(b.body);
  });

  it('filters by availability, condition and type', async () => {
    const res = await request(ctx.app)
      .get('/vehicles?availability=available&condition=active&type=ALS')
      .set('Authorization', ADMIN);
    expect(res.body.data.map((v: { registrationNumber: string }) => v.registrationNumber)).toEqual([
      'TS09EA1041',
      'TS09EA1044',
      'TS09EA1047',
      'TS09EA1050',
    ]);
  });

  it('400 for a bad filter, 403 for a user, 401 without a token', async () => {
    expect((await request(ctx.app).get('/vehicles?type=XYZ').set('Authorization', ADMIN)).status).toBe(400);
    expect((await request(ctx.app).get('/vehicles').set('Authorization', USER1)).status).toBe(403);
    expect((await request(ctx.app).get('/ambulances')).status).toBe(401);
  });
});

describe('PATCH /vehicles/:id/condition', () => {
  const setCondition = (id: string, condition: unknown) =>
    request(ctx.app).patch(`/vehicles/${id}/condition`).set('Authorization', ADMIN).send({ condition });

  it('a broken-down vehicle is never suggested; fixing it makes it available again', async () => {
    const before = await request(ctx.app).get(`/bookings/${SEED.bookingId(61)}/suggestion`).set('Authorization', ADMIN);
    const suggestedId: string = before.body.suggestion.vehicle.id;

    const broken = await setCondition(suggestedId, 'breakdown');
    expect(broken.status).toBe(200);
    expect(broken.body).toMatchObject({ condition: 'breakdown', mapStatus: 'breakdown', dispatchable: false });

    const after = await request(ctx.app).get(`/bookings/${SEED.bookingId(61)}/suggestion`).set('Authorization', ADMIN);
    expect(after.body.suggestion.vehicle.id).not.toBe(suggestedId);

    const fixed = await setCondition(suggestedId, 'active');
    expect(fixed.body).toMatchObject({ mapStatus: 'available', dispatchable: true });
  });

  it('409 VEHICLE_BUSY while the vehicle is on a trip', async () => {
    const res = await setCondition(SEED.vehicleId(1), 'breakdown');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('VEHICLE_BUSY');
  });

  it('400 bad value, 404 unknown vehicle, 403 for a user', async () => {
    expect((await setCondition(SEED.vehicleId(41), 'exploded')).status).toBe(400);
    expect((await setCondition('00000000-0000-0000-0000-000000000000', 'breakdown')).status).toBe(404);
    const asUser = await request(ctx.app)
      .patch(`/vehicles/${SEED.vehicleId(41)}/condition`)
      .set('Authorization', USER1)
      .send({ condition: 'breakdown' });
    expect(asUser.status).toBe(403);
  });
});
