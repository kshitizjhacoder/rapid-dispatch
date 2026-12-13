export const USER_ROLES = ['user', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Row of `users`. */
export interface User {
  id: string;
  name: string;
  email: string;
  /** Normalised: +91 followed by 10 digits. */
  phone: string;
  address: string;
  locationId: number;
  role: UserRole;
  phoneVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
