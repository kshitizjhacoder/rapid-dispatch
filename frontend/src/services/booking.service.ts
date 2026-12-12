import { http } from '@/api/client';
import type { Booking, BookingDetail, BookingListQuery, BookingStatus, CreateBookingInput, Page } from '@/types';

export const bookingService = {
  create: (input: CreateBookingInput) => http.post<Booking>('/bookings', input),

  /** Users get their own bookings; admins get everyone's. */
  list: (query: BookingListQuery, signal?: AbortSignal) =>
    http.get<Page<Booking>>(
      '/bookings',
      {
        status: query.status,
        priority: query.priority,
        q: query.q?.trim(),
        page: query.page,
        limit: query.limit,
        sort: query.sort,
      },
      signal,
    ),

  get: (id: string, signal?: AbortSignal) => http.get<BookingDetail>(`/bookings/${id}`, undefined, signal),

  changeStatus: (id: string, status: BookingStatus) => http.patch<Booking>(`/bookings/${id}/status`, { status }),
};
