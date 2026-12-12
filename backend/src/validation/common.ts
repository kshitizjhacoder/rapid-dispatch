import { z } from 'zod';
import { normalizeIndianPhone } from '../domain/phone';

/** Accepts common Indian formats and outputs +91XXXXXXXXXX. */
export const phoneSchema = z.string().trim().transform((value, ctx) => {
  const phone = normalizeIndianPhone(value);
  if (!phone) {
    ctx.addIssue({ code: 'custom', message: 'Enter a valid 10-digit Indian mobile number' });
    return z.NEVER;
  }
  return phone;
});

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: 'Enter a valid email address' }));

export const nameSchema = z.string().trim().min(2, 'Name must be at least 2 characters').max(100);
