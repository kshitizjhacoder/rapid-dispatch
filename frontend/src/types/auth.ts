export type UserRole = 'admin' | 'user';

export interface User {
  id: string;
  name: string;
  email: string;
  /** +91 followed by 10 digits. */
  phone: string;
  address: string;
  locationId: number;
  role: UserRole;
  phoneVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OtpChallenge {
  message: string;
  phone: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  /** Only sent by the API in OTP test mode. */
  devOtp?: string;
}

export interface AuthSession {
  token: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
  user: User;
}

export interface SignupInput {
  name: string;
  email: string;
  phone: string;
  address: string;
  locationId: number;
}
