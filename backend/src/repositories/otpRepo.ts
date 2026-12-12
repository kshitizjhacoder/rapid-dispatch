import type { Queryable } from '../db/pool';
import type { OtpPurpose } from '../entities';

// All time comparisons use the database clock (now()), so app-server clock drift can't matter.

/**
 * Transaction-scoped lock on one phone number. Concurrent OTP requests for the same
 * phone queue up here, so the resend limit can't be bypassed by firing requests in parallel.
 * Released automatically at COMMIT/ROLLBACK.
 */
export async function lockPhone(db: Queryable, phone: string): Promise<void> {
  await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`otp:${phone}`]);
}

/** Seconds until another OTP may be sent to this phone (0 = allowed now). */
export async function secondsUntilResendAllowed(db: Queryable, phone: string, resendSeconds: number): Promise<number> {
  const { rows } = await db.query<{ wait: number | null }>(
    `SELECT ceil(extract(epoch FROM (max(created_at) + make_interval(secs => $2)) - now()))::int AS wait
     FROM otp_codes WHERE phone = $1`,
    [phone, resendSeconds],
  );
  return Math.max(0, rows[0]?.wait ?? 0);
}

/** Expires every still-usable code for the phone: only the newest code ever works. */
export async function expireActiveOtps(db: Queryable, phone: string): Promise<void> {
  await db.query(
    `UPDATE otp_codes SET expires_at = now()
     WHERE phone = $1 AND consumed_at IS NULL AND expires_at > now()`,
    [phone],
  );
}

export async function insertOtp(
  db: Queryable,
  otp: { phone: string; purpose: OtpPurpose; codeHash: string; ttlSeconds: number },
): Promise<{ id: string; expiresAt: Date }> {
  const { rows } = await db.query<{ id: string; expires_at: Date }>(
    `INSERT INTO otp_codes (phone, purpose, code_hash, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(secs => $4))
     RETURNING id, expires_at`,
    [otp.phone, otp.purpose, otp.codeHash, otp.ttlSeconds],
  );
  const row = rows[0]!;
  return { id: row.id, expiresAt: row.expires_at };
}

export interface ActiveOtp {
  id: string;
  codeHash: string;
  attempts: number;
  expired: boolean;
}

/**
 * The newest unconsumed code for a phone, locked FOR UPDATE so two parallel
 * verify calls can't both use it or both skip the attempt counter.
 */
export async function findLatestUnconsumedOtpForUpdate(db: Queryable, phone: string): Promise<ActiveOtp | null> {
  const { rows } = await db.query<{ id: string; code_hash: string; attempts: number; expired: boolean }>(
    `SELECT id, code_hash, attempts, expires_at <= now() AS expired
     FROM otp_codes
     WHERE phone = $1 AND consumed_at IS NULL
     ORDER BY created_at DESC, id DESC
     LIMIT 1
     FOR UPDATE`,
    [phone],
  );
  const row = rows[0];
  return row ? { id: row.id, codeHash: row.code_hash, attempts: row.attempts, expired: row.expired } : null;
}

export async function incrementOtpAttempts(db: Queryable, id: string): Promise<number> {
  const { rows } = await db.query<{ attempts: number }>(
    'UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1 RETURNING attempts',
    [id],
  );
  return rows[0]!.attempts;
}

export async function consumeOtp(db: Queryable, id: string): Promise<void> {
  await db.query('UPDATE otp_codes SET consumed_at = now() WHERE id = $1', [id]);
}
