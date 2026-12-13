import type { BookingListQuery } from '@/types';

/** One place for cache keys, so invalidation matches what was fetched. */
export const queryKeys = {
  me: ['auth', 'me'] as const,
  locations: ['locations'] as const,
  hospitals: ['hospitals'] as const,
  bookings: {
    all: ['bookings'] as const,
    list: (query: BookingListQuery) => ['bookings', 'list', query] as const,
    detail: (id: string) => ['bookings', 'detail', id] as const,
    suggestion: (id: string) => ['bookings', 'suggestion', id] as const,
  },
  vehicles: ['vehicles'] as const,
};
