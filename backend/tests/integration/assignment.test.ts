import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { rankVehicles } from '../../src/domain/ranking';
import { listDispatchCandidates } from '../../src/repositories/vehicleRepo';
import { bearer, resetDatabase, SEED } from '../helpers/fixtures';
import { createTestContext } from '../helpers/testApp';

const ctx = createTestContext();
const ADMIN = bearer(ctx.config.jwt.secret, SEED.adminId, 'admin');
const USER1 = bearer(ctx.config.jwt.secret, SEED.userId(1), 'user');

// Seeded requested bookings
const CRITICAL = SEED.bookingId(61); // pickup Hitech City
const URGENT = SEED.bookingId(62); // pickup LB Nagar
const NORMAL = SEED.bookingId(63); // pickup Secunderabad

beforeEach(() => resetDatabase(ctx.pool));
afterAll(() => ctx.pool.end());

const suggest = (id: string, auth = ADMIN) =>
  request(ctx.app).get(`/bookings/${id}/suggestion`).set('Authorization', auth);
const assign = (id: string, body?: object, auth = ADMIN) => {
  const req = request(ctx.app).post(`/bookings/${id}/assign`).set('Authorization', auth);
  return body ? req.send(body) : req;
};

async function createBooking(priority = 'normal', locationId = 4): Promise<string> {
  const res = await request(ctx.app)
    .post('/bookings')
    .set('Authorization', USER1)
    .send({ patientName: 'Race Test', patientPhone: '9000011111', pickup: { locationId }, hospitalId: 1, priority });
  expect(res.status).toBe(201);
  return res.body.id;
}

/** Puts every available vehicle except `keep` out of service. */
async function onlyDispatchable(...keep: string[]) {
  await ctx.pool.query(
    `UPDATE vehicles SET condition = 'breakdown' WHERE availability = 'available' AND NOT (id = ANY($1::uuid[]))`,
    [keep],
  );
}

async function vehicleState(id: string) {
  const { rows } = await ctx.pool.query<{ availability: string }>('SELECT availability FROM vehicles WHERE id = $1', [id]);
  return rows[0]!.availability;
}

async function activeBookingsOnVehicle(id: string): Promise<number> {
  const { rows } = await ctx.pool.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM bookings
     WHERE vehicle_id = $1 AND status IN ('assigned','en_route','at_pickup','to_hospital')`,
    [id],
  );
  return rows[0]!.n;
}

describe('GET /bookings/:id/suggestion', () => {
  it('critical: suggests the nearest ALS, matching the ranking rules', async () => {
    const res = await suggest(CRITICAL);
    expect(res.status).toBe(200);

    const { rows } = await ctx.pool.query('SELECT pickup_lat AS lat, pickup_lng AS lng FROM bookings WHERE id = $1', [CRITICAL]);
    const [expected] = rankVehicles('critical', rows[0], await listDispatchCandidates(ctx.pool));

    expect(res.body.suggestion).toMatchObject({
      vehicle: { id: expected!.vehicle.id, type: 'ALS' },
      driver: { id: expect.any(String), name: expect.any(String) },
      distanceKm: expected!.distanceKm,
      etaMinutes: expected!.etaMinutes,
      alsFallback: false,
    });
  });

  it('never suggests a broken-down or busy vehicle', async () => {
    for (const id of [CRITICAL, URGENT, NORMAL]) {
      const { body } = await suggest(id);
      const n = Number(body.suggestion.vehicle.id.slice(-2));
      expect(n).toBeGreaterThanOrEqual(41); // 1–40 busy
      expect(n).toBeLessThanOrEqual(50); // 51–52 breakdown
    }
  });

  it('returns suggestion: null when nothing is free', async () => {
    await onlyDispatchable();
    const res = await suggest(NORMAL);
    expect(res.status).toBe(200);
    expect(res.body.suggestion).toBeNull();
  });

  it('409 BOOKING_NOT_ASSIGNABLE for a booking that is not requested', async () => {
    const res = await suggest(SEED.bookingId(1));
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: 'BOOKING_NOT_ASSIGNABLE', details: { currentStatus: 'assigned' } });
  });

  it('403 for a normal user', async () => {
    expect((await suggest(NORMAL, USER1)).status).toBe(403);
  });
});

describe('POST /bookings/:id/assign', () => {
  it('assigns the suggested vehicle: booking, vehicle and history all updated', async () => {
    const { body: s } = await suggest(URGENT);
    const res = await assign(URGENT, { vehicleId: s.suggestion.vehicle.id });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'assigned',
      vehicle: { id: s.suggestion.vehicle.id },
      driver: { id: s.suggestion.driver.id },
      toPickupKm: s.suggestion.distanceKm,
      etaMinutes: s.suggestion.etaMinutes,
      toHospitalKm: expect.any(Number),
    });
    expect(await vehicleState(s.suggestion.vehicle.id)).toBe('busy');

    const detail = await request(ctx.app).get(`/bookings/${URGENT}`).set('Authorization', ADMIN);
    expect(detail.body.history.at(-1)).toMatchObject({
      fromStatus: 'requested',
      toStatus: 'assigned',
      changedBy: { id: SEED.adminId },
    });
  });

  it('without vehicleId, assigns the nearest suitable vehicle', async () => {
    const { body: s } = await suggest(CRITICAL);
    const res = await assign(CRITICAL);
    expect(res.status).toBe(200);
    expect(res.body.vehicle).toMatchObject({ id: s.suggestion.vehicle.id, type: 'ALS' });
  });

  it('critical falls back to BLS when no ALS is free', async () => {
    await ctx.pool.query(`UPDATE vehicles SET condition = 'breakdown' WHERE type = 'ALS' AND availability = 'available'`);
    const { body: s } = await suggest(CRITICAL);
    expect(s.suggestion).toMatchObject({ vehicle: { type: 'BLS' }, alsFallback: true });

    const res = await assign(CRITICAL);
    expect(res.status).toBe(200);
    expect(res.body.vehicle.type).toBe('BLS');
  });

  it('409 ALS_REQUIRED when an admin picks a BLS for a critical booking while an ALS is free', async () => {
    const res = await assign(CRITICAL, { vehicleId: SEED.vehicleId(42) }); // 42 is an available BLS
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: 'ALS_REQUIRED', details: { suggestion: { vehicle: { type: 'ALS' } } } });
  });

  it('409 VEHICLE_UNAVAILABLE for a busy or broken-down vehicle, with a fresh suggestion', async () => {
    for (const vehicleId of [SEED.vehicleId(1), SEED.vehicleId(52)]) {
      const res = await assign(NORMAL, { vehicleId });
      expect(res.status).toBe(409);
      expect(res.body.error).toMatchObject({
        code: 'VEHICLE_UNAVAILABLE',
        details: { vehicleId, suggestion: { vehicle: { id: expect.any(String) } } },
      });
    }
    // nothing changed
    const detail = await request(ctx.app).get(`/bookings/${NORMAL}`).set('Authorization', ADMIN);
    expect(detail.body.status).toBe('requested');
  });

  it('404 VEHICLE_NOT_FOUND for an unknown vehicle', async () => {
    const res = await assign(NORMAL, { vehicleId: '00000000-0000-0000-0000-000000000000' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('VEHICLE_NOT_FOUND');
  });

  it('409 NO_AMBULANCE_AVAILABLE when nothing is free; booking stays requested', async () => {
    await onlyDispatchable();
    const res = await assign(NORMAL);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NO_AMBULANCE_AVAILABLE');
    const { rows } = await ctx.pool.query('SELECT status FROM bookings WHERE id = $1', [NORMAL]);
    expect(rows[0].status).toBe('requested');
  });

  it('409 BOOKING_NOT_ASSIGNABLE when already assigned', async () => {
    expect((await assign(NORMAL)).status).toBe(200);
    const again = await assign(NORMAL);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('BOOKING_NOT_ASSIGNABLE');
  });

  it('400 for a malformed vehicleId or unknown fields; 403 for a user; 404 for an unknown booking', async () => {
    expect((await assign(NORMAL, { vehicleId: 'x' })).status).toBe(400);
    expect((await assign(NORMAL, { vehicle: SEED.vehicleId(41) })).status).toBe(400);
    expect((await assign(NORMAL, undefined, USER1)).status).toBe(403);
    expect((await assign('00000000-0000-0000-0000-000000000000')).status).toBe(404);
  });
});

describe('concurrency: one ambulance can never be on two bookings', () => {
  it('two dispatchers confirm the SAME vehicle for two bookings at once → one 200, one 409', async () => {
    const [a, b] = [await createBooking(), await createBooking()];
    const vehicleId = SEED.vehicleId(43);

    const results = await Promise.all([assign(a, { vehicleId }), assign(b, { vehicleId })]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409)!.body.error.code).toBe('VEHICLE_UNAVAILABLE');
    expect(await activeBookingsOnVehicle(vehicleId)).toBe(1);
  });

  it('two "assign nearest" at once for the same spot → both succeed with DIFFERENT vehicles', async () => {
    const [a, b] = [await createBooking('normal', 4), await createBooking('normal', 4)];
    const results = await Promise.all([assign(a), assign(b)]);

    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(results[0]!.body.vehicle.id).not.toBe(results[1]!.body.vehicle.id);
  });

  it('five clicks on the same booking at once → exactly one assignment, one vehicle used', async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => assign(URGENT)));

    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.body.error?.code === 'BOOKING_NOT_ASSIGNABLE')).toHaveLength(4);
    const { rows } = await ctx.pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM vehicles WHERE availability = 'busy'`);
    expect(rows[0]!.n).toBe(41); // 40 seeded + 1
  });

  it('one free vehicle, three bookings at once → one 200, two NO_AMBULANCE_AVAILABLE', async () => {
    await onlyDispatchable(SEED.vehicleId(45));
    const ids = [await createBooking(), await createBooking(), await createBooking()];

    const results = await Promise.all(ids.map((id) => assign(id)));

    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.body.error?.code === 'NO_AMBULANCE_AVAILABLE')).toHaveLength(2);
    expect(await activeBookingsOnVehicle(SEED.vehicleId(45))).toBe(1);
  });

  it('the database itself rejects a second active booking on a vehicle (last line of defence)', async () => {
    await expect(
      ctx.pool.query(`UPDATE bookings SET status = 'assigned', vehicle_id = $1, driver_id = $2 WHERE id = $3`, [
        SEED.vehicleId(1), // already on active booking 1
        SEED.driverId(1),
        NORMAL,
      ]),
    ).rejects.toMatchObject({ code: '23505', constraint: 'bookings_one_active_per_vehicle_uq' });
  });
});
