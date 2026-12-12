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
