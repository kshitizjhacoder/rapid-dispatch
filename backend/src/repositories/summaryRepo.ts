import type { Queryable } from '../db/pool';
import type { BookingStatus } from '../entities';

/**
 * Bookings created on `date` (a calendar day in `timeZone`).
 * The range is computed once ([day start, next day start) converted to timestamptz), so
 * Postgres can use the index on created_at instead of converting every row's timestamp.
 */
const DAY_RANGE = `b.created_at >= ($1::date::timestamp AT TIME ZONE $2)
               AND b.created_at <  (($1::date + 1)::timestamp AT TIME ZONE $2)`;

export async function countBookingsByStatus(
  db: Queryable,
  date: string,
  timeZone: string,
): Promise<{ status: BookingStatus; count: number }[]> {
  const { rows } = await db.query<{ status: BookingStatus; count: number }>(
    `SELECT b.status, count(*)::int AS count FROM bookings b WHERE ${DAY_RANGE} GROUP BY b.status`,
    [date, timeZone],
  );
  return rows;
}

/**
 * Average minutes from 'requested' to 'at_pickup', over that day's bookings that reached
 * the pickup. Uses the status history timestamps. null when none reached a pickup.
 */
export async function averageMinutesToPickup(
  db: Queryable,
  date: string,
  timeZone: string,
): Promise<{ averageMinutes: number | null; sampleSize: number }> {
  const { rows } = await db.query<{ avg_minutes: string | null; sample_size: number }>(
    `SELECT round((avg(extract(epoch FROM p.changed_at - r.changed_at)) / 60)::numeric, 1) AS avg_minutes,
            count(*)::int AS sample_size
     FROM bookings b
     JOIN booking_status_history r ON r.booking_id = b.id AND r.to_status = 'requested'
     JOIN booking_status_history p ON p.booking_id = b.id AND p.to_status = 'at_pickup'
     WHERE ${DAY_RANGE}`,
    [date, timeZone],
  );
  const row = rows[0];
  return {
    averageMinutes: row?.avg_minutes == null ? null : Number(row.avg_minutes),
    sampleSize: row?.sample_size ?? 0,
  };
}
