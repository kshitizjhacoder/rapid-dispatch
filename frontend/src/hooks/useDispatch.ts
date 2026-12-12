import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { POLL_INTERVAL_MS } from '@/constants/config';
import { dispatchService } from '@/services/dispatch.service';
import { summaryService } from '@/services/summary.service';
import { vehicleService } from '@/services/vehicle.service';
import type { Suggestion, SuggestionResponse, Vehicle } from '@/types';

/** The whole fleet with counts; polled for the live map. */
export function useFleet() {
  return useQuery({
    queryKey: queryKeys.vehicles,
    queryFn: ({ signal }) => vehicleService.list(signal),
    refetchInterval: POLL_INTERVAL_MS,
  });
}

/** Suggestion for a waiting booking; polled because the fleet keeps changing. */
export function useSuggestion(bookingId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.bookings.suggestion(bookingId ?? ''),
    queryFn: ({ signal }) => dispatchService.suggestion(bookingId!, signal),
    enabled: Boolean(bookingId) && enabled,
    refetchInterval: POLL_INTERVAL_MS,
  });
}

/** Fresh suggestion the API sends back with 409 VEHICLE_UNAVAILABLE, if any. */
export function suggestionFromConflict(err: unknown): Suggestion | null | undefined {
  if (!(err instanceof ApiError) || err.code !== 'VEHICLE_UNAVAILABLE') return undefined;
  const details = err.details as { suggestion?: Suggestion | null } | undefined;
  return details?.suggestion;
}

export function useAssign() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ bookingId, vehicleId }: { bookingId: string; vehicleId: string }) =>
      dispatchService.assign(bookingId, vehicleId),
    onError: (err, { bookingId }) => {
      // Show the next-nearest ambulance straight away instead of waiting for the next poll.
      const next = suggestionFromConflict(err);
      if (next !== undefined) {
        queryClient.setQueryData<SuggestionResponse>(queryKeys.bookings.suggestion(bookingId), { bookingId, suggestion: next });
      }
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.vehicles }),
      ]),
  });
}

export function useSetVehicleCondition() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, condition }: { id: string; condition: Vehicle['condition'] }) => vehicleService.setCondition(id, condition),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.vehicles }),
        queryClient.invalidateQueries({ queryKey: ['bookings', 'suggestion'] }),
      ]),
  });
}

export function useDailySummary() {
  return useQuery({ queryKey: ['summary', 'daily'], queryFn: () => summaryService.daily(), refetchInterval: 30_000 });
}
