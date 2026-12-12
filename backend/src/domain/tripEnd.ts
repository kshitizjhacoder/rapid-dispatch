import type { BookingStatus } from '../entities';
import type { LatLng } from './geo';

export interface TripForEnding {
  /** Status before the change. */
  from: BookingStatus;
  to: 'completed' | 'cancelled';
  hasVehicle: boolean;
  toPickupKm: number | null;
  toHospitalKm: number | null;
  pickup: LatLng;
  hospital: LatLng;
}

export interface TripEndEffect {
  /** Set the vehicle back to 'available'. */
  releaseVehicle: boolean;
  /** Kilometres to add to the vehicle's odometer. */
  addOdometerKm: number;
  /** Where the vehicle now is; null = unchanged. */
  newPosition: LatLng | null;
}

const NO_EFFECT: TripEndEffect = { releaseVehicle: false, addOdometerKm: 0, newPosition: null };

/**
 * What happens to the vehicle when a booking completes or is cancelled.
 *
 * | change                          | vehicle     | odometer               | position   |
 * |---------------------------------|-------------|------------------------|------------|
 * | to_hospital → completed         | available   | + to pickup + to hosp. | hospital   |
 * | requested   → cancelled         | (none yet)  | –                      | –          |
 * | assigned    → cancelled         | available   | + 0 (hadn't left)      | unchanged  |
 * | en_route / at_pickup → cancelled| available   | + to pickup            | pickup     |
 */
export function tripEndEffect(trip: TripForEnding): TripEndEffect {
  if (!trip.hasVehicle) return NO_EFFECT;

  const toPickup = trip.toPickupKm ?? 0;
  const toHospital = trip.toHospitalKm ?? 0;

  if (trip.to === 'completed') {
    return { releaseVehicle: true, addOdometerKm: round1(toPickup + toHospital), newPosition: trip.hospital };
  }

  switch (trip.from) {
    case 'assigned':
      return { releaseVehicle: true, addOdometerKm: 0, newPosition: null };
    case 'en_route':
    case 'at_pickup':
      return { releaseVehicle: true, addOdometerKm: round1(toPickup), newPosition: trip.pickup };
    default:
      // requested has no vehicle; later statuses can't be cancelled (the status machine stops them first).
      return { releaseVehicle: true, addOdometerKm: 0, newPosition: null };
  }
}

/** odometer_km is numeric(10,1). */
function round1(km: number): number {
  return Math.round(km * 10) / 10;
}
