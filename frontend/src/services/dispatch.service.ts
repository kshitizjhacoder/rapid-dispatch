import { http } from '@/api/client';
import type { Booking, SuggestionResponse } from '@/types';

export const dispatchService = {
  /** Nearest suitable ambulance for a waiting booking (ALS first for critical). */
  suggestion: (bookingId: string, signal?: AbortSignal) =>
    http.get<SuggestionResponse>(`/bookings/${bookingId}/suggestion`, undefined, signal),

  /** Assigns the confirmed vehicle. 409 VEHICLE_UNAVAILABLE carries a fresh suggestion in details. */
  assign: (bookingId: string, vehicleId: string) => http.post<Booking>(`/bookings/${bookingId}/assign`, { vehicleId }),
};
