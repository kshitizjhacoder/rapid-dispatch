import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api/queryKeys';
import { FINISHED_STATUSES } from '@/constants/booking';
import { POLL_INTERVAL_MS } from '@/constants/config';
import { bookingService } from '@/services/booking.service';
import type { BookingListQuery, BookingStatus, CreateBookingInput } from '@/types';

const isFinished = (status: BookingStatus) => FINISHED_STATUSES.includes(status);

/** One booking with its history; polls while the trip is still going. */
export function useBooking(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.bookings.detail(id ?? ''),
    queryFn: ({ signal }) => bookingService.get(id!, signal),
    enabled: Boolean(id),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && isFinished(status) ? false : POLL_INTERVAL_MS;
    },
  });
}

export function useBookingList(query: BookingListQuery, { poll = false }: { poll?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.bookings.list(query),
    queryFn: ({ signal }) => bookingService.list(query, signal),
    placeholderData: keepPreviousData,
    refetchInterval: poll ? POLL_INTERVAL_MS : false,
  });
}

export function useCreateBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBookingInput) => bookingService.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all }),
  });
}

/** Moves a booking to a new status (admins), or cancels it. Refreshes every booking view. */
export function useChangeStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: BookingStatus }) => bookingService.changeStatus(id, status),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.vehicles }),
      ]),
  });
}
