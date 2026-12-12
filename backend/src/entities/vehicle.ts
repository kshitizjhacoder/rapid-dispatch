export const VEHICLE_TYPES = ['BLS', 'ALS'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

/** Physical state. */
export const VEHICLE_CONDITIONS = ['active', 'breakdown'] as const;
export type VehicleCondition = (typeof VEHICLE_CONDITIONS)[number];

/** Booked or not. Kept separate from condition. */
export const VEHICLE_AVAILABILITIES = ['available', 'busy'] as const;
export type VehicleAvailability = (typeof VEHICLE_AVAILABILITIES)[number];

/** Row of `vehicles` (an ambulance). */
export interface Vehicle {
  id: string;
  registrationNumber: string;
  type: VehicleType;
  condition: VehicleCondition;
  availability: VehicleAvailability;
  lat: number;
  lng: number;
  /** numeric(10,1): converted from pg's string to a number in the repository. */
  odometerKm: number;
  createdAt: Date;
  updatedAt: Date;
}
