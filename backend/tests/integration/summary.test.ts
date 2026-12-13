import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bearer, resetDatabase, SEED } from '../helpers/fixtures';
import { createTestContext } from '../helpers/testApp';

const ctx = createTestContext();
const ADMIN = bearer(ctx.config.jwt.secret, SEED.adminId, 'admin');
const USER1 = bearer(ctx.config.jwt.secret, SEED.userId(1), 'user');

// A fixed past day, so results don't depend on when the tests run.
const DAY = '2026-01-15';

/**
 * Adds a booking created at `createdIst` (IST wall time on DAY) with a history chain
 * whose steps happen `minutesAfter` the request: e.g. { assigned: 2, en_route: 4, at_pickup: 10 }.
 */
async function bookingOnDay(createdIst: string, status: string, minutesAfter: Record<string, number>) {
  const created = `${DAY} ${createdIst} Asia/Kolkata`;
  const { rows } = await ctx.pool.query<{ id: string }>(
    `INSERT INTO bookings (user_id, patient_name, patient_phone, pickup_address, pickup_lat, pickup_lng,
                           hospital_id, priority, status, vehicle_id, driver_id, created_at)
     VALUES ($1, 'Summary Test', '+919000099999', 'Somewhere', 17.4, 78.4, 1, 'normal', $2::booking_status,
             CASE WHEN $2::booking_status IN ('requested', 'cancelled') THEN NULL ELSE $3::uuid END,
             CASE WHEN $2::booking_status IN ('requested', 'cancelled') THEN NULL ELSE $4::uuid END,
             $5::timestamptz)
     RETURNING id`,
    [SEED.userId(1), status, SEED.vehicleId(41), SEED.driverId(41), created],
  );
  const id = rows[0]!.id;
  let previous: string | null = null;
  for (const [to, minutes] of Object.entries({ requested: 0, ...minutesAfter })) {
    await ctx.pool.query(
      `INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_at)
       VALUES ($1, $2, $3, $4::timestamptz + make_interval(mins => $5))`,
      [id, previous, to, created, minutes],
    );
    previous = to;
  }
}

beforeAll(async () => {
  await resetDatabase(ctx.pool);
  // All on vehicle 41 but never two active at once: they are completed/cancelled/requested.
  await bookingOnDay('09:00', 'completed', { assigned: 2, en_route: 3, at_pickup: 10, to_hospital: 12, completed: 30 });
  await bookingOnDay('13:30', 'completed', { assigned: 1, en_route: 2, at_pickup: 20, to_hospital: 22, completed: 40 });
  await bookingOnDay('18:00', 'cancelled', { cancelled: 5 });
  // 23:50 IST is still DAY in India, even though it is 18:20 UTC
  await bookingOnDay('23:50', 'requested', {});
  // 00:10 IST the next day must NOT count
  await ctx.pool.query(
    `INSERT INTO bookings (user_id, patient_name, patient_phone, pickup_address, pickup_lat, pickup_lng, hospital_id, priority, created_at)
     VALUES ($1, 'Next Day', '+919000099998', 'Somewhere', 17.4, 78.4, 1, 'normal', '2026-01-16 00:10 Asia/Kolkata')`,
    [SEED.userId(1)],
  );
});
afterAll(() => ctx.pool.end());

describe('GET /summary/daily', () => {
  it('counts that day’s bookings per status (IST calendar day) and averages requested → at_pickup', async () => {
    const res = await request(ctx.app).get(`/summary/daily?date=${DAY}`).set('Authorization', ADMIN);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      date: DAY,
      timeZone: 'Asia/Kolkata',
      totalBookings: 4,
      byStatus: {
        requested: 1,
        assigned: 0,
        en_route: 0,
        at_pickup: 0,
        to_hospital: 0,
        completed: 2,
        cancelled: 1,
      },
      averageMinutesRequestedToPickup: 15, // (10 + 20) / 2
      bookingsReachedPickup: 2,
    });
  });

  it('a day with no bookings: zeros and a null average', async () => {
    const res = await request(ctx.app).get('/summary/daily?date=2020-02-29').set('Authorization', ADMIN);
    expect(res.body).toMatchObject({ totalBookings: 0, averageMinutesRequestedToPickup: null, bookingsReachedPickup: 0 });
  });

  it('defaults to today', async () => {
    const res = await request(ctx.app).get('/summary/daily').set('Authorization', ADMIN);
    expect(res.status).toBe(200);
    expect(res.body.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('400 for a bad date, 403 for a user', async () => {
    expect((await request(ctx.app).get('/summary/daily?date=15-01-2026').set('Authorization', ADMIN)).status).toBe(400);
    expect((await request(ctx.app).get('/summary/daily?date=2026-02-30').set('Authorization', ADMIN)).status).toBe(400);
    expect((await request(ctx.app).get('/summary/daily').set('Authorization', USER1)).status).toBe(403);
  });
});
