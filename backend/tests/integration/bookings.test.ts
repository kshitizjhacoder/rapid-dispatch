import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bearer, resetDatabase, SEED } from '../helpers/fixtures';
import { createTestContext } from '../helpers/testApp';

const ctx = createTestContext();
const ADMIN = bearer(ctx.config.jwt.secret, SEED.adminId, 'admin');
const USER1 = bearer(ctx.config.jwt.secret, SEED.userId(1), 'user');
const USER2 = bearer(ctx.config.jwt.secret, SEED.userId(2), 'user');

beforeAll(() => resetDatabase(ctx.pool));
afterAll(() => ctx.pool.end());

const validBooking = (overrides: Record<string, unknown> = {}) => ({
  patientName: 'Ravi Teja',
  patientPhone: '98480 22338',
  pickup: { locationId: 1 },
  hospitalId: 2,
  priority: 'urgent',
  ...overrides,
});

describe('POST /bookings', () => {
  it('201: creates a requested booking from a preset pickup area', async () => {
    const res = await request(ctx.app).post('/bookings').set('Authorization', USER1).send(validBooking());

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      patientName: 'Ravi Teja',
      patientPhone: '+919848022338',
      pickup: { locationId: 1, address: 'Gachibowli Main Road, Gachibowli', lat: 17.4401, lng: 78.3489 },
      hospital: { id: 2, name: 'Lifeline Multispeciality' },
      priority: 'urgent',
      status: 'requested',
      vehicle: null,
      driver: null,
      requestedBy: { id: SEED.userId(1), name: 'Asha Rao' },
      etaMinutes: null,
    });

    const detail = await request(ctx.app).get(`/bookings/${res.body.id}`).set('Authorization', USER1);
    expect(detail.body.history).toEqual([
      { fromStatus: null, toStatus: 'requested', changedAt: expect.any(String), changedBy: { id: SEED.userId(1), name: 'Asha Rao' } },
    ]);
  });

  it('201: accepts raw coordinates with an address', async () => {
    const res = await request(ctx.app)
      .post('/bookings')
      .set('Authorization', ADMIN)
      .send(validBooking({ pickup: { lat: 17.385, lng: 78.4867, address: 'Charminar, Old City' }, priority: 'critical' }));

    expect(res.status).toBe(201);
    expect(res.body.pickup).toEqual({ locationId: null, address: 'Charminar, Old City', lat: 17.385, lng: 78.4867 });
    expect(res.body.requestedBy.id).toBe(SEED.adminId);
  });

  it('400 VALIDATION_ERROR lists every bad field', async () => {
    const res = await request(ctx.app)
      .post('/bookings')
      .set('Authorization', USER1)
      .send({ patientName: '', patientPhone: '123', pickup: {}, hospitalId: 'x', priority: 'high' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((d: { field: string }) => d.field).sort();
    expect(fields).toEqual(['hospitalId', 'patientName', 'patientPhone', 'pickup', 'priority']);
  });

  it('400 when pickup mixes both shapes or coordinates are out of range', async () => {
    for (const pickup of [{ locationId: 1, lat: 17.4 }, { lat: 95, lng: 78.4, address: 'Somewhere' }]) {
      const res = await request(ctx.app).post('/bookings').set('Authorization', USER1).send(validBooking({ pickup }));
      expect(res.status).toBe(400);
      // mixed shapes → "pickup"; lat 95 → zod knows the intended shape and points at "pickup.lat"
      expect(res.body.error.details[0].field).toMatch(/^pickup(\.lat)?$/);
    }
  });

  it('400 INVALID_HOSPITAL / INVALID_LOCATION for unknown references', async () => {
    const hospital = await request(ctx.app).post('/bookings').set('Authorization', USER1).send(validBooking({ hospitalId: 99 }));
    expect(hospital.status).toBe(400);
    expect(hospital.body.error.code).toBe('INVALID_HOSPITAL');

    const location = await request(ctx.app)
      .post('/bookings')
      .set('Authorization', USER1)
      .send(validBooking({ pickup: { locationId: 99 } }));
    expect(location.status).toBe(400);
    expect(location.body.error.code).toBe('INVALID_LOCATION');
  });

  it('401 without a token', async () => {
    const res = await request(ctx.app).post('/bookings').send(validBooking());
    expect(res.status).toBe(401);
  });
});

describe('GET /bookings', () => {
  it('a user only sees their own bookings', async () => {
    const res = await request(ctx.app).get('/bookings?limit=100').set('Authorization', USER1);
    expect(res.status).toBe(200);
    expect(res.body.total).toBeGreaterThanOrEqual(7); // 7 seeded + any created above
    expect(res.body.data.every((b: { requestedBy: { id: string } }) => b.requestedBy.id === SEED.userId(1))).toBe(true);
  });

  it('an admin sees everything, with page metadata', async () => {
    const res = await request(ctx.app).get('/bookings?limit=5&page=2').set('Authorization', ADMIN);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 2, limit: 5 });
    expect(res.body.data).toHaveLength(5);
    expect(res.body.total).toBeGreaterThanOrEqual(63);
    expect(res.body.totalPages).toBe(Math.ceil(res.body.total / 5));
  });

  it('filters by one or more statuses and priorities', async () => {
    const res = await request(ctx.app)
      .get('/bookings?status=en_route,at_pickup&priority=critical&limit=100')
      .set('Authorization', ADMIN);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    for (const b of res.body.data) {
      expect(['en_route', 'at_pickup']).toContain(b.status);
      expect(b.priority).toBe('critical');
    }
  });

  it('sort=priority puts critical first, then oldest first within a priority', async () => {
    const res = await request(ctx.app).get('/bookings?status=requested&sort=priority').set('Authorization', ADMIN);
    const rank = { critical: 0, urgent: 1, normal: 2 } as const;
    const rows: { priority: keyof typeof rank; createdAt: string }[] = res.body.data;
    for (let i = 1; i < rows.length; i++) {
      const prev = rows[i - 1]!;
      const cur = rows[i]!;
      expect(rank[prev.priority] < rank[cur.priority] || (prev.priority === cur.priority && prev.createdAt <= cur.createdAt)).toBe(true);
    }
    expect(rows[0]!.priority).toBe('critical');
  });

  it('sort=recent (default) is newest first', async () => {
    const res = await request(ctx.app).get('/bookings?limit=20').set('Authorization', ADMIN);
    const times = res.body.data.map((b: { createdAt: string }) => b.createdAt);
    expect(times).toEqual([...times].sort().reverse());
  });

  it('q searches driver name, case-insensitive', async () => {
    const res = await request(ctx.app).get('/bookings?q=RAVI&limit=100').set('Authorization', ADMIN);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(4); // seeded drivers 1, 14, 27, 40 are "Ravi …"
    for (const b of res.body.data) expect(b.driver.name).toMatch(/ravi/i);
  });

  it('q searches vehicle registration number, partial match', async () => {
    const res = await request(ctx.app).get('/bookings?q=ea1004').set('Authorization', ADMIN);
    expect(res.body.total).toBe(1);
    expect(res.body.data[0].vehicle.registrationNumber).toBe('TS09EA1004');
  });

  it('LIKE wildcards in q are literal', async () => {
    const res = await request(ctx.app).get(`/bookings?q=${encodeURIComponent('%')}`).set('Authorization', ADMIN);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
  });

  it('400 for invalid filters', async () => {
    for (const qs of ['status=flying', 'priority=high', 'limit=500', 'page=0', 'sort=random']) {
      const res = await request(ctx.app).get(`/bookings?${qs}`).set('Authorization', ADMIN);
      expect(res.status, qs).toBe(400);
    }
  });
});

describe('GET /bookings/:id', () => {
  it('returns the booking with its full status history, oldest first', async () => {
    // seed booking 4: active, status to_hospital, vehicle TS09EA1004
    const res = await request(ctx.app).get(`/bookings/${SEED.bookingId(4)}`).set('Authorization', ADMIN);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'to_hospital',
      vehicle: { registrationNumber: 'TS09EA1004', type: 'ALS' },
      driver: { id: SEED.driverId(4) },
    });
    expect(res.body.history.map((h: { toStatus: string }) => h.toStatus)).toEqual([
      'requested',
      'assigned',
      'en_route',
      'at_pickup',
      'to_hospital',
    ]);
    expect(res.body.history[0].fromStatus).toBeNull();
  });

  it('the owner can see it; another user gets 404', async () => {
    const own = await request(ctx.app).get(`/bookings/${SEED.bookingId(1)}`).set('Authorization', USER1);
    expect(own.status).toBe(200);

    const other = await request(ctx.app).get(`/bookings/${SEED.bookingId(1)}`).set('Authorization', USER2);
    expect(other.status).toBe(404);
    expect(other.body.error.code).toBe('BOOKING_NOT_FOUND');
  });

  it('400 for a malformed id, 404 for an unknown one', async () => {
    const bad = await request(ctx.app).get('/bookings/not-an-id').set('Authorization', ADMIN);
    expect(bad.status).toBe(400);

    const unknown = await request(ctx.app)
      .get('/bookings/00000000-0000-0000-0000-000000000000')
      .set('Authorization', ADMIN);
    expect(unknown.status).toBe(404);
  });
});
