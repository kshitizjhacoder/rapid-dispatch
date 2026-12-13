import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import type { Pool } from 'pg';
import { SEEDS_DIR } from '../../src/db/migrate';
import type { UserRole } from '../../src/entities';

/** Fixed ids from db/seeds/001_seed.sql. */
export const SEED = {
  adminId: 'a0000000-0000-0000-0000-000000000001',
  /** user n (1–10): a0000000-0000-0000-0000-0000000001nn */
  userId: (n: number) => `a0000000-0000-0000-0000-0000000001${String(n).padStart(2, '0')}`,
  /** vehicle n (1–52): 1–40 busy, 41–50 available (41, 44, 47, 50 are ALS), 51–52 breakdown */
  vehicleId: (n: number) => `e0000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`,
  driverId: (n: number) => `d0000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`,
  /** booking n (1–63): 1–40 active, 41–55 completed, 56–60 cancelled, 61–63 requested */
  bookingId: (n: number) => `b0000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`,
} as const;

/** "Authorization: Bearer …" for a seeded user, signed with the test secret (skips the OTP flow). */
export function bearer(secret: string, userId: string, role: UserRole): string {
  return `Bearer ${jwt.sign({ role }, secret, { subject: userId, expiresIn: 600 })}`;
}

/**
 * Puts the test database back to exactly the seed state. Test files that change
 * the fleet (assign, complete, cancel) call this so they don't depend on run order.
 */
export async function resetDatabase(pool: Pool): Promise<void> {
  await pool.query(`
    TRUNCATE booking_status_history, bookings, vehicle_drivers, vehicles, drivers,
             otp_codes, users, hospitals, locations
    RESTART IDENTITY CASCADE`);
  for (const file of (await readdir(SEEDS_DIR)).filter((f) => f.endsWith('.sql')).sort()) {
    await pool.query(await readFile(path.join(SEEDS_DIR, file), 'utf8'));
  }
}
