import type { BookingPriority, VehicleAvailability, VehicleCondition, VehicleType } from '../entities';
import { etaMinutes, roadKm, type LatLng } from './geo';

/** The fields ranking needs. Extra fields (registration number, driver...) pass through untouched. */
export interface RankableVehicle extends LatLng {
  id: string;
  type: VehicleType;
  condition: VehicleCondition;
  availability: VehicleAvailability;
  /** Has a current row in vehicle_drivers. A vehicle without a driver can't go anywhere. */
  hasDriver: boolean;
}

export interface RankedVehicle<V extends RankableVehicle> {
  vehicle: V;
  distanceKm: number;
  etaMinutes: number;
}

/** Active, not booked, and has a driver. */
export function isDispatchable(v: RankableVehicle): boolean {
  return v.condition === 'active' && v.availability === 'available' && v.hasDriver;
}

/**
 * Orders dispatchable vehicles by preference for a booking:
 * - critical: every ALS by distance first, then BLS by distance (BLS is only a fallback
 *   when no ALS is free; the brief says an ALS must go to critical bookings when one is free)
 * - urgent / normal: nearest first, any type
 * Ties on distance are broken by id so the order is always the same.
 */
export function rankVehicles<V extends RankableVehicle>(
  priority: BookingPriority,
  pickup: LatLng,
  vehicles: readonly V[],
): RankedVehicle<V>[] {
  const ranked = vehicles.filter(isDispatchable).map((vehicle) => {
    const distanceKm = roadKm(vehicle, pickup);
    return { vehicle, distanceKm, etaMinutes: etaMinutes(distanceKm) };
  });

  const typeRank = (v: RankableVehicle) => (priority === 'critical' && v.type === 'ALS' ? 0 : 1);

  return ranked.sort(
    (a, b) =>
      typeRank(a.vehicle) - typeRank(b.vehicle) ||
      a.distanceKm - b.distanceKm ||
      a.vehicle.id.localeCompare(b.vehicle.id),
  );
}

/** True when a critical booking had to fall back to a BLS ambulance (no ALS free). */
export function isAlsFallback(priority: BookingPriority, chosen: RankableVehicle): boolean {
  return priority === 'critical' && chosen.type !== 'ALS';
}
