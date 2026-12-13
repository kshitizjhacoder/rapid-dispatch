export const OTP_PURPOSES = ['signup', 'login'] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];

/** Row of `otp_codes`. Only the hash of the code is ever stored. */
export interface OtpCode {
  /** bigserial: pg returns int8 as a string. */
  id: string;
  phone: string;
  purpose: OtpPurpose;
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  consumedAt: Date | null;
  createdAt: Date;
}
