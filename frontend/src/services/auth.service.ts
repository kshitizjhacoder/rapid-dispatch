import { http } from '@/api/client';
import type { AuthSession, OtpChallenge, SignupInput, User } from '@/types';

export const authService = {
  /** Creates the account and texts a signup code. */
  signup: (input: SignupInput) => http.post<{ user: User; otp: OtpChallenge }>('/auth/signup', input),

  /** Texts a login code to a registered phone. Also used to resend a code. */
  requestLoginOtp: (phone: string) => http.post<{ otp: OtpChallenge }>('/auth/login', { phone }),

  verifyOtp: (phone: string, code: string) => http.post<AuthSession>('/auth/verify-otp', { phone, code }),

  me: () => http.get<{ user: User }>('/auth/me'),
};
