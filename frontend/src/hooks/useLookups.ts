import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/api/queryKeys';
import { lookupService } from '@/services/lookup.service';

/** Preset pickup areas; they never change while the app runs. */
export function useLocations() {
  return useQuery({ queryKey: queryKeys.locations, queryFn: lookupService.locations, staleTime: Infinity });
}

export function useHospitals() {
  return useQuery({ queryKey: queryKeys.hospitals, queryFn: lookupService.hospitals, staleTime: Infinity });
}
