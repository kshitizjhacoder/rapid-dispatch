import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export const OTP_LENGTH = 6;

/** A uniformly random 6-digit code from a cryptographically secure source, e.g. "042917". */
export function generateOtp(): string {
  return randomInt(0, 10 ** OTP_LENGTH).toString().padStart(OTP_LENGTH, '0');
}

/**
 * HMAC-SHA256 of "phone:code" with a server secret. The plain code is never stored.
 * Binding the phone means a hash copied to another phone's row would not verify,
 * and the secret means a leaked table can't be brute-forced offline (only 10^6 codes).
 */
export function hashOtp(code: string, phone: string, secret: string): string {
  return createHmac('sha256', secret).update(`${phone}:${code}`).digest('hex');
}

/** Constant-time comparison, so response timing reveals nothing about the code. */
export function otpMatches(code: string, phone: string, secret: string, storedHash: string): boolean {
  const actual = Buffer.from(hashOtp(code, phone, secret), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function otpSmsText(code: string, ttlSeconds: number): string {
  const minutes = Math.round(ttlSeconds / 60);
  return `${code} is your RapidDispatch login code. It expires in ${minutes} min. Do not share it with anyone.`;
}
