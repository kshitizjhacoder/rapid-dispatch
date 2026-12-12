import type { BookingStatus } from './booking';

/** Row of `booking_status_history`: one per status change. */
export interface BookingStatusHistory {
  id: string;
  bookingId: string;
  /** null for the first row (→ requested). */
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  /** null for system or seed changes. */
  changedBy: string | null;
  changedAt: Date;
}
