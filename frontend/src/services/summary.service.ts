import { http } from '@/api/client';
import type { BookingStatus } from '@/types';

export interface DailySummary {
  date: string;
  timeZone: string;
  totalBookings: number;
  byStatus: Record<BookingStatus, number>;
  averageMinutesRequestedToPickup: number | null;
  bookingsReachedPickup: number;
}

export const summaryService = {
  /** Today in the service's time zone when no date is given. */
  daily: (date?: string) => http.get<DailySummary>('/summary/daily', { date }),
};
