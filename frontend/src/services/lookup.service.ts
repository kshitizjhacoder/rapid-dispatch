import { http } from '@/api/client';
import type { Hospital, ListResponse, Location } from '@/types';

export const lookupService = {
  locations: () => http.get<ListResponse<Location>>('/locations').then((r) => r.data),
  hospitals: () => http.get<ListResponse<Hospital>>('/hospitals').then((r) => r.data),
};
