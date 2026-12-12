import { Router, type RequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { BOOKING_STATUSES, type BookingStatus } from '../entities';
import { requireRole } from '../middleware/auth';
import { averageMinutesToPickup, countBookingsByStatus } from '../repositories/summaryRepo';

/** All dates are calendar days in this zone (the service runs in India). */
export const SUMMARY_TIME_ZONE = 'Asia/Kolkata';

function todayIn(timeZone: string): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(),
  );
}

const querySchema = z.object({
  date: z.iso.date({ message: 'Use YYYY-MM-DD' }).optional(),
});

/**
 * GET /summary/daily?date=YYYY-MM-DD (admin), default today
 * → bookings per status for bookings created that day, and the average minutes
 *   from requested to at_pickup.
 */
export function summaryRouter(pool: Pool, requireAuth: RequestHandler): Router {
  const router = Router();

  router.get('/summary/daily', requireAuth, requireRole('admin'), async (req, res) => {
    const { date = todayIn(SUMMARY_TIME_ZONE) } = querySchema.parse(req.query);

    const [counts, pickup] = await Promise.all([
      countBookingsByStatus(pool, date, SUMMARY_TIME_ZONE),
      averageMinutesToPickup(pool, date, SUMMARY_TIME_ZONE),
    ]);

    // Every status appears, with 0 when there were none.
    const byStatus = Object.fromEntries(BOOKING_STATUSES.map((s) => [s, 0])) as Record<BookingStatus, number>;
    for (const { status, count } of counts) byStatus[status] = count;

    res.json({
      date,
      timeZone: SUMMARY_TIME_ZONE,
      totalBookings: counts.reduce((sum, c) => sum + c.count, 0),
      byStatus,
      averageMinutesRequestedToPickup: pickup.averageMinutes,
      bookingsReachedPickup: pickup.sampleSize,
    });
  });

  return router;
}
