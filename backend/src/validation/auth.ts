import { z } from 'zod';
import { OTP_LENGTH } from '../domain/otp';
import { emailSchema, nameSchema, phoneSchema } from './common';

// strictObject: unknown fields are rejected instead of silently ignored (e.g. "role": "admin").

export const signupSchema = z.strictObject({
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema,
  address: z.string().trim().min(3, 'Address must be at least 3 characters').max(300),
  locationId: z.number().int().positive(),
});
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.strictObject({
  phone: phoneSchema,
});
export type LoginInput = z.infer<typeof loginSchema>;

export const verifyOtpSchema = z.strictObject({
  phone: phoneSchema,
  code: z.string().trim().regex(new RegExp(`^\\d{${OTP_LENGTH}}$`), `OTP must be ${OTP_LENGTH} digits`),
});
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
