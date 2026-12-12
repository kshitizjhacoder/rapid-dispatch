import type { Person } from './booking';

export type VehicleType = 'ALS' | 'BLS';
/** Colour on the map: blue, red, grey. */
export type MapStatus = 'available' | 'busy' | 'breakdown';

export interface Vehicle {
  id: string;
  registrationNumber: string;
  type: VehicleType;
  condition: 'active' | 'breakdown';
  availability: 'available' | 'busy';
  mapStatus: MapStatus;
  dispatchable: boolean;
  lat: number;
  lng: number;
  odometerKm: number;
  driver: Person | null;
  activeBookingId: string | null;
  updatedAt: string;
}

export interface FleetSummary {
  total: number;
  available: number;
  busy: number;
  breakdown: number;
}

export interface FleetResponse {
  data: Vehicle[];
  summary: FleetSummary;
}

export interface Suggestion {
  vehicle: { id: string; registrationNumber: string; type: VehicleType; lat: number; lng: number };
  driver: Person;
  distanceKm: number;
  etaMinutes: number;
  /** Critical booking getting a BLS because no ALS is free. */
  alsFallback: boolean;
}

export interface SuggestionResponse {
  bookingId: string;
  suggestion: Suggestion | null;
}
