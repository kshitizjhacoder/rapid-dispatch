import type { VehicleType } from './vehicle';

export const BOOKING_STATUSES = [
  'requested',
  'assigned',
  'en_route',
  'at_pickup',
  'to_hospital',
  'completed',
  'cancelled',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const BOOKING_PRIORITIES = ['critical', 'urgent', 'normal'] as const;
export type BookingPriority = (typeof BOOKING_PRIORITIES)[number];

export interface Person {
  id: string;
  name: string;
  phone: string;
}

export interface Booking {
  id: string;
  patientName: string;
  patientPhone: string;
  pickup: { locationId: number | null; address: string; lat: number; lng: number };
  hospital: { id: number; name: string; address: string; lat: number; lng: number };
  priority: BookingPriority;
  status: BookingStatus;
  vehicle: { id: string; registrationNumber: string; type: VehicleType; lat: number; lng: number } | null;
  /** Driver at assignment time. */
  driver: Person | null;
  requestedBy: { id: string; name: string };
  toPickupKm: number | null;
  toHospitalKm: number | null;
  etaMinutes: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface StatusHistoryEntry {
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  changedAt: string;
  changedBy: { id: string; name: string } | null;
}

export interface BookingDetail extends Booking {
  history: StatusHistoryEntry[];
}

export interface CreateBookingInput {
  patientName: string;
  patientPhone: string;
  pickup: { locationId: number };
  hospitalId: number;
  priority: BookingPriority;
}

export interface BookingListQuery {
  status?: BookingStatus[];
  priority?: BookingPriority[];
  /** Vehicle registration number or driver name (admin). */
  q?: string;
  page?: number;
  limit?: number;
  sort?: 'recent' | 'priority';
}
