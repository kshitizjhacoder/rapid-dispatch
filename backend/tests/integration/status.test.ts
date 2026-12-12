import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { bearer, resetDatabase, SEED } from '../helpers/fixtures';
import { createTestContext } from '../helpers/testApp';

const ctx = createTestContext();
const ADMIN = bearer(ctx.config.jwt.secret, SEED.adminId, 'admin');
const USER1 = bearer(ctx.config.jwt.secret, SEED.userId(1), 'user');
const USER2 = bearer(ctx.config.jwt.secret, SEED.userId(2), 'user');

// Seeded bookings: 1 assigned (user 1), 2 en_route, 3 at_pickup, 4 to_hospital,
// 41 completed, 56 cancelled, 61 requested (user 1), 63 requested (user 3)
const B = SEED.bookingId;

beforeEach(() => resetDatabase(ctx.pool));
afterAll(() => ctx.pool.end());

const patch = (id: string, status: unknown, auth = ADMIN) =>
  request(ctx.app).patch(`/bookings/${id}/status`).set('Authorization', auth).send({ status });

interface VehicleRow {
  availability: string;
  odometer_km: string;
  lat: number;
  lng: number;
}
async function vehicle(id: string): Promise<VehicleRow> {
  const { rows } = await ctx.pool.query<VehicleRow>(
    'SELECT availability, odometer_km, lat, lng FROM vehicles WHERE id = $1',
    [id],
  );
  return rows[0]!;
}

async function bookingRow(id: string) {
  const { rows } = await ctx.pool.query<{ status: string; to_pickup_km: string; to_hospital_km: string; vehicle_id: string; pickup_lat: number; pickup_lng: number; hospital_id: number }>(
    'SELECT status, to_pickup_km, to_hospital_km, vehicle_id, pickup_lat, pickup_lng, hospital_id FROM bookings WHERE id = $1',
    [id],
  );
  return rows[0]!;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

describe('PATCH /bookings/:id/status: the happy path', () => {
  it('moves one step and records history', async () => {
    const res = await patch(B(1), 'en_route');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('en_route');

    const detail = await request(ctx.app).get(`/bookings/${B(1)}`).set('Authorization', ADMIN);
    expect(detail.body.history.at(-1)).toMatchObject({ fromStatus: 'assigned', toStatus: 'en_route', changedBy: { id: SEED.adminId } });
    expect((await vehicle(SEED.vehicleId(1))).availability).toBe('busy');
  });

  it('full trip: create → assign → … → completed frees the vehicle, adds km, parks it at the hospital', async () => {
    const created = await request(ctx.app)
      .post('/bookings')
      .set('Authorization', USER1)
      .send({ patientName: 'Full Trip', patientPhone: '9000012345', pickup: { locationId: 3 }, hospitalId: 5, priority: 'urgent' });
    const id: string = created.body.id;

    const assigned = await request(ctx.app).post(`/bookings/${id}/assign`).set('Authorization', ADMIN);
    expect(assigned.status).toBe(200);
    const vehicleId: string = assigned.body.vehicle.id;
    const before = await vehicle(vehicleId);

    for (const next of ['en_route', 'at_pickup', 'to_hospital', 'completed']) {
      const res = await patch(id, next);
      expect(res.status, `→ ${next}`).toBe(200);
      expect(res.body.status).toBe(next);
    }

    const after = await vehicle(vehicleId);
    const b = await bookingRow(id);
    expect(after.availability).toBe('available');
    expect(Number(after.odometer_km)).toBeCloseTo(
      Number(before.odometer_km) + round1(Number(b.to_pickup_km) + Number(b.to_hospital_km)),
      1,
    );
    const { rows } = await ctx.pool.query('SELECT lat, lng FROM hospitals WHERE id = 5');
    expect({ lat: after.lat, lng: after.lng }).toEqual(rows[0]);

    const detail = await request(ctx.app).get(`/bookings/${id}`).set('Authorization', ADMIN);
    expect(detail.body.history.map((h: { toStatus: string }) => h.toStatus)).toEqual([
      'requested', 'assigned', 'en_route', 'at_pickup', 'to_hospital', 'completed',
    ]);
    const times = detail.body.history.map((h: { changedAt: string }) => h.changedAt);
    expect(times).toEqual([...times].sort());
  });

  it('a released vehicle can be assigned again', async () => {
    expect((await patch(B(4), 'completed')).status).toBe(200); // vehicle 4 (ALS) frees up
    const res = await request(ctx.app)
      .post(`/bookings/${B(63)}/assign`)
      .set('Authorization', ADMIN)
      .send({ vehicleId: SEED.vehicleId(4) });
    expect(res.status).toBe(200);
    expect(res.body.vehicle.id).toBe(SEED.vehicleId(4));
  });
});

describe('PATCH /bookings/:id/status: invalid moves are 409', () => {
  it.each([
    ['skipping a step', 1, 'at_pickup', 'assigned', ['en_route', 'cancelled']],
    ['going backwards', 2, 'assigned', 'en_route', ['at_pickup', 'cancelled']],
    ['staying put', 2, 'en_route', 'en_route', ['at_pickup', 'cancelled']],
    ['jumping to completed', 1, 'completed', 'assigned', ['en_route', 'cancelled']],
    ['cancel from to_hospital', 4, 'cancelled', 'to_hospital', ['completed']],
    ['anything after completed', 41, 'cancelled', 'completed', []],
    ['anything after cancelled', 56, 'requested', 'cancelled', []],
  ])('%s', async (_name, n, to, from, allowed) => {
    const before = await bookingRow(B(n));
    const res = await patch(B(n), to);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: 'INVALID_TRANSITION', details: { from, to, allowed } });
    expect(await bookingRow(B(n))).toEqual(before); // nothing changed
  });

  it('409 USE_ASSIGN_ENDPOINT for requested → assigned', async () => {
    const res = await patch(B(61), 'assigned');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('USE_ASSIGN_ENDPOINT');
  });

  it('cancel from to_hospital leaves the vehicle busy', async () => {
    await patch(B(4), 'cancelled');
    expect((await vehicle(SEED.vehicleId(4))).availability).toBe('busy');
  });
});

describe('cancelling releases the vehicle according to how far the trip got', () => {
  it('from requested: no vehicle involved', async () => {
    const res = await patch(B(61), 'cancelled');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'cancelled', vehicle: null });
  });

  it('from assigned: vehicle free, odometer and position unchanged', async () => {
    const before = await vehicle(SEED.vehicleId(1));
    expect((await patch(B(1), 'cancelled')).status).toBe(200);
    expect(await vehicle(SEED.vehicleId(1))).toEqual({ ...before, availability: 'available' });
  });

  it.each([
    ['en_route', 2],
    ['at_pickup', 3],
  ])('from %s: vehicle free, drove to the pickup', async (_from, n) => {
    const vehicleId = SEED.vehicleId(n);
    const before = await vehicle(vehicleId);
    const b = await bookingRow(B(n));

    expect((await patch(B(n), 'cancelled')).status).toBe(200);

    const after = await vehicle(vehicleId);
    expect(after.availability).toBe('available');
    expect(Number(after.odometer_km)).toBeCloseTo(Number(before.odometer_km) + round1(Number(b.to_pickup_km)), 1);
    expect({ lat: after.lat, lng: after.lng }).toEqual({ lat: b.pickup_lat, lng: b.pickup_lng });
  });
});

describe('who may change a status', () => {
  it('a user may cancel their own booking while it is requested', async () => {
    const res = await patch(B(61), 'cancelled', USER1);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelled');
  });

  it('403 when a user tries to advance, or cancel after assignment', async () => {
    expect((await patch(B(1), 'en_route', USER1)).status).toBe(403);
    expect((await patch(B(1), 'cancelled', USER1)).status).toBe(403);
  });

  it('404 for another user’s booking', async () => {
    const res = await patch(B(61), 'cancelled', USER2);
    expect(res.status).toBe(404);
  });

  it('401 without a token', async () => {
    const res = await request(ctx.app).patch(`/bookings/${B(1)}/status`).send({ status: 'en_route' });
    expect(res.status).toBe(401);
  });
});

describe('validation', () => {
  it.each([['flying'], [''], [null], [42]])('400 for status %j', async (status) => {
    const res = await patch(B(1), status);
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('status');
  });

  it('400 for unknown fields and malformed ids; 404 for unknown bookings', async () => {
    const extra = await request(ctx.app)
      .patch(`/bookings/${B(1)}/status`)
      .set('Authorization', ADMIN)
      .send({ status: 'en_route', vehicleId: SEED.vehicleId(2) });
    expect(extra.status).toBe(400);
    expect((await patch('nope', 'en_route')).status).toBe(400);
    expect((await patch('00000000-0000-0000-0000-000000000000', 'en_route')).status).toBe(404);
  });
});

describe('concurrency', () => {
  it('two dispatchers advance the same booking at once → one 200, one 409', async () => {
    const results = await Promise.all([patch(B(1), 'en_route'), patch(B(1), 'en_route')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);

    const { rows } = await ctx.pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM booking_status_history WHERE booking_id = $1 AND to_status = 'en_route'`,
      [B(1)],
    );
    expect(rows[0]!.n).toBe(1);
  });

  it('complete and cancel at the same moment → exactly one wins', async () => {
    // booking 3 is at_pickup: both to_hospital and cancelled are legal from here
    const results = await Promise.all([patch(B(3), 'to_hospital'), patch(B(3), 'cancelled')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });
});
