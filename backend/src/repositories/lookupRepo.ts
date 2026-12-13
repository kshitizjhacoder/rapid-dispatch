import type { Queryable } from '../db/pool';
import type { Hospital, Location } from '../entities';

export async function listLocations(db: Queryable): Promise<Location[]> {
  const { rows } = await db.query<Location>('SELECT id, name, address, lat, lng FROM locations ORDER BY name');
  return rows;
}

export async function listHospitals(db: Queryable): Promise<Hospital[]> {
  const { rows } = await db.query<Hospital>('SELECT id, name, address, lat, lng FROM hospitals ORDER BY name');
  return rows;
}

export async function findLocationById(db: Queryable, id: number): Promise<Location | null> {
  const { rows } = await db.query<Location>('SELECT id, name, address, lat, lng FROM locations WHERE id = $1', [id]);
  return rows[0] ?? null;
}

export async function findHospitalById(db: Queryable, id: number): Promise<Hospital | null> {
  const { rows } = await db.query<Hospital>('SELECT id, name, address, lat, lng FROM hospitals WHERE id = $1', [id]);
  return rows[0] ?? null;
}
