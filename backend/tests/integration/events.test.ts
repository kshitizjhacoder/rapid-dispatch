import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { createNotificationHandler } from '../../src/consumer/notificationHandler';
import type { BookingEvent, EventQueue } from '../../src/queue';
import { bearer, resetDatabase, SEED } from '../helpers/fixtures';
import { createTestContext } from '../helpers/testApp';

const ctx = createTestContext();
const ADMIN = bearer(ctx.config.jwt.secret, SEED.adminId, 'admin');
const B = SEED.bookingId;

let received: BookingEvent[] = [];
let stopConsumer: () => Promise<void>;

beforeEach(async () => {
  await resetDatabase(ctx.pool);
  received = [];
  ctx.sms.sent.length = 0;
  // The real consumer plus a spy, as one handler.
  const notify = createNotificationHandler(ctx.sms);
  stopConsumer = ctx.queue.subscribe(async (event) => {
    received.push(event);
    await notify(event);
  });
});
afterEach(() => stopConsumer());
afterAll(() => ctx.pool.end());

const patch = (id: string, status: string) =>
  request(ctx.app).patch(`/bookings/${id}/status`).set('Authorization', ADMIN).send({ status });

describe('booking events', () => {
  it('assigning publishes booking.assigned and the patient gets an SMS', async () => {
    const res = await request(ctx.app).post(`/bookings/${B(61)}/assign`).set('Authorization', ADMIN);
    expect(res.status).toBe(200);
    await ctx.queue.drain();

    expect(received).toEqual([
      {
        type: 'booking.assigned',
        eventId: expect.any(String),
        occurredAt: expect.any(String),
        bookingId: B(61),
        patientName: res.body.patientName,
        patientPhone: res.body.patientPhone,
        hospitalName: res.body.hospital.name,
        vehicleNumber: res.body.vehicle.registrationNumber,
        vehicleType: res.body.vehicle.type,
        driverName: res.body.driver.name,
        driverPhone: res.body.driver.phone,
        etaMinutes: res.body.etaMinutes,
      },
    ]);
    expect(ctx.sms.sent).toHaveLength(1);
    expect(ctx.sms.sent[0]!.phone).toBe(res.body.patientPhone);
    expect(ctx.sms.sent[0]!.text).toContain(res.body.vehicle.registrationNumber);
  });

  it('completing publishes booking.completed', async () => {
    expect((await patch(B(4), 'completed')).status).toBe(200);
    await ctx.queue.drain();

    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({ type: 'booking.completed', bookingId: B(4) });
    expect(ctx.sms.sent[0]!.text).toMatch(/has reached/);
  });

  it('other status changes, cancels and failed requests publish nothing', async () => {
    await patch(B(1), 'en_route'); // advance
    await patch(B(2), 'cancelled'); // cancel
    await patch(B(4), 'assigned'); // 409
    await request(ctx.app).post(`/bookings/${B(1)}/assign`).set('Authorization', ADMIN); // 409
    await ctx.queue.drain();
    expect(received).toEqual([]);
  });

  it('a failing queue does not fail the request: the booking change is already committed', async () => {
    const broken: EventQueue = {
      publish: async () => {
        throw new Error('queue unreachable');
      },
      subscribe: () => async () => undefined,
    };
    const app = createApp({ config: ctx.config, pool: ctx.pool, eventQueue: broken, smsSender: ctx.sms });
    const originalError = console.error;
    console.error = () => undefined; // the publish failure is logged on purpose
    try {
      const res = await request(app).post(`/bookings/${B(62)}/assign`).set('Authorization', ADMIN);
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('assigned');
    } finally {
      console.error = originalError;
    }
  });
});
