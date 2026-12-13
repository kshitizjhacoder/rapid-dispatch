export const BOOKING_PRIORITIES = ['critical', 'urgent', 'normal'] as const;
export type BookingPriority = (typeof BOOKING_PRIORITIES)[number];

/** In flow order. 'cancelled' is the side exit. */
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

/** Statuses during which the vehicle is on the trip. */
export const ACTIVE_BOOKING_STATUSES = ['assigned', 'en_route', 'at_pickup', 'to_hospital'] as const satisfies readonly BookingStatus[];

/** Row of `bookings`. */
export interface Booking {
  id: string;
  userId: string;
  patientName: string;
  patientPhone: string;
  pickupLocationId: number | null;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  hospitalId: number;
  priority: BookingPriority;
  status: BookingStatus;
  vehicleId: string | null;
  /** Snapshot of the driver at assignment time. */
  driverId: string | null;
  toPickupKm: number | null;
  toHospitalKm: number | null;
  etaMinutes: number | null;
  createdAt: Date;
  updatedAt: Date;
}
