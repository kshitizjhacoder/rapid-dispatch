import type { Queryable } from '../db/pool';
import type { RankableVehicle } from '../domain/ranking';
import type { VehicleType } from '../entities';

/** A vehicle that could be dispatched, with its current driver. */
export interface DispatchCandidate extends RankableVehicle {
  registrationNumber: string;
  driver: { id: string; name: string; phone: string } | null;
}

interface CandidateRow {
  id: string;
  registration_number: string;
  type: VehicleType;
  condition: 'active';
  availability: 'available';
  lat: number;
  lng: number;
  driver_id: string | null;
  driver_name: string | null;
  driver_phone: string | null;
}

/** The current, active driver of each vehicle (vehicle_drivers row with unassigned_at IS NULL). */
const CURRENT_DRIVER_JOIN = `
  LEFT JOIN vehicle_drivers vd ON vd.vehicle_id = v.id AND vd.unassigned_at IS NULL
  LEFT JOIN drivers d          ON d.id = vd.driver_id AND d.is_active`;

/**
 * Vehicles that are active and available right now, with their driver if any.
 * No lock: this is only a snapshot to rank. The claim (claimVehicle) is what's atomic.
 */
export async function listDispatchCandidates(db: Queryable): Promise<DispatchCandidate[]> {
  const { rows } = await db.query<CandidateRow>(
    `SELECT v.id, v.registration_number, v.type, v.condition, v.availability, v.lat, v.lng,
            d.id AS driver_id, d.name AS driver_name, d.phone AS driver_phone
     FROM vehicles v ${CURRENT_DRIVER_JOIN}
     WHERE v.condition = 'active' AND v.availability = 'available'`,
  );
  return rows.map((r) => ({
    id: r.id,
    registrationNumber: r.registration_number,
    type: r.type,
    condition: r.condition,
    availability: r.availability,
    lat: r.lat,
    lng: r.lng,
    hasDriver: r.driver_id !== null,
    driver: r.driver_id === null ? null : { id: r.driver_id, name: r.driver_name!, phone: r.driver_phone! },
  }));
}

/**
 * Frees a vehicle after its trip ends: back to 'available', odometer increased,
 * and moved to newPosition if given (otherwise it stays where it is).
 */
export async function releaseVehicle(
  db: Queryable,
  release: { vehicleId: string; addOdometerKm: number; newPosition: { lat: number; lng: number } | null },
): Promise<void> {
  await db.query(
    `UPDATE vehicles
     SET availability = 'available',
         odometer_km  = odometer_km + $2,
         lat          = COALESCE($3, lat),
         lng          = COALESCE($4, lng)
     WHERE id = $1`,
    [release.vehicleId, release.addOdometerKm, release.newPosition?.lat ?? null, release.newPosition?.lng ?? null],
  );
}

/** How a vehicle shows on the map: grey (breakdown), red (busy), blue (available). */
export type MapStatus = 'available' | 'busy' | 'breakdown';

export interface VehicleView {
  id: string;
  registrationNumber: string;
  type: VehicleType;
  condition: 'active' | 'breakdown';
  availability: 'available' | 'busy';
  mapStatus: MapStatus;
  /** Can be assigned right now (active, available, has a driver). */
  dispatchable: boolean;
  lat: number;
  lng: number;
  odometerKm: number;
  driver: { id: string; name: string; phone: string } | null;
  /** The booking it is on, if busy. */
  activeBookingId: string | null;
  updatedAt: Date;
}

export interface VehicleFilters {
  availability?: 'available' | 'busy';
  condition?: 'active' | 'breakdown';
  type?: VehicleType;
}

export async function listVehicles(db: Queryable, filters: VehicleFilters = {}): Promise<VehicleView[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  for (const [column, value] of [
    ['v.availability', filters.availability],
    ['v.condition', filters.condition],
    ['v.type', filters.type],
  ] as const) {
    if (value === undefined) continue;
    params.push(value);
    conditions.push(`${column} = $${params.length}`);
  }

  const { rows } = await db.query<{
    id: string;
    registration_number: string;
    type: VehicleType;
    condition: 'active' | 'breakdown';
    availability: 'available' | 'busy';
    lat: number;
    lng: number;
    odometer_km: string;
    updated_at: Date;
    driver_id: string | null;
    driver_name: string | null;
    driver_phone: string | null;
    active_booking_id: string | null;
  }>(
    `SELECT v.id, v.registration_number, v.type, v.condition, v.availability, v.lat, v.lng, v.odometer_km, v.updated_at,
            d.id AS driver_id, d.name AS driver_name, d.phone AS driver_phone,
            b.id AS active_booking_id
     FROM vehicles v ${CURRENT_DRIVER_JOIN}
     LEFT JOIN bookings b ON b.vehicle_id = v.id
                         AND b.status IN ('assigned', 'en_route', 'at_pickup', 'to_hospital')
     ${conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''}
     ORDER BY v.registration_number`,
    params,
  );

  return rows.map((r) => {
    const hasDriver = r.driver_id !== null;
    const mapStatus: MapStatus = r.condition === 'breakdown' ? 'breakdown' : r.availability;
    return {
      id: r.id,
      registrationNumber: r.registration_number,
      type: r.type,
      condition: r.condition,
      availability: r.availability,
      mapStatus,
      dispatchable: r.condition === 'active' && r.availability === 'available' && hasDriver,
      lat: r.lat,
      lng: r.lng,
      odometerKm: Number(r.odometer_km),
      driver: hasDriver ? { id: r.driver_id!, name: r.driver_name!, phone: r.driver_phone! } : null,
      activeBookingId: r.active_booking_id,
      updatedAt: r.updated_at,
    };
  });
}

/**
 * Marks a vehicle active or broken down, but only while it is not on a trip.
 * Returns 'not_found' | 'busy' | 'updated'.
 */
export async function setVehicleCondition(
  db: Queryable,
  vehicleId: string,
  condition: 'active' | 'breakdown',
): Promise<'not_found' | 'busy' | 'updated'> {
  const { rowCount } = await db.query(
    `UPDATE vehicles SET condition = $2 WHERE id = $1 AND availability = 'available'`,
    [vehicleId, condition],
  );
  if ((rowCount ?? 0) > 0) return 'updated';
  return (await vehicleExists(db, vehicleId)) ? 'busy' : 'not_found';
}

export async function vehicleExists(db: Queryable, id: string): Promise<boolean> {
  const { rowCount } = await db.query('SELECT 1 FROM vehicles WHERE id = $1', [id]);
  return (rowCount ?? 0) > 0;
}

/**
 * Atomically claims a vehicle: flips it to 'busy' only if it is still active, available
 * and has an active current driver. Returns the driver id, or null if someone else got it first.
 *
 * Why this is race-safe: if two transactions run this UPDATE on the same row, Postgres
 * makes the second wait for the first to commit, then re-checks the WHERE clause against
 * the new row. availability is now 'busy', so the second matches 0 rows.
 */
export async function claimVehicle(db: Queryable, vehicleId: string): Promise<{ driverId: string } | null> {
  const { rows } = await db.query<{ driver_id: string }>(
    `UPDATE vehicles v
     SET availability = 'busy'
     FROM vehicle_drivers vd
     JOIN drivers d ON d.id = vd.driver_id AND d.is_active
     WHERE v.id = $1
       AND v.availability = 'available'
       AND v.condition = 'active'
       AND vd.vehicle_id = v.id
       AND vd.unassigned_at IS NULL
     RETURNING vd.driver_id`,
    [vehicleId],
  );
  return rows[0] ? { driverId: rows[0].driver_id } : null;
}
