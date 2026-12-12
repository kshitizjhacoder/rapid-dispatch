import { http } from '@/api/client';
import type { FleetResponse, Vehicle } from '@/types';

export const vehicleService = {
  list: (signal?: AbortSignal) => http.get<FleetResponse>('/vehicles', undefined, signal),
  setCondition: (id: string, condition: Vehicle['condition']) =>
    http.patch<Vehicle>(`/vehicles/${id}/condition`, { condition }),
};
