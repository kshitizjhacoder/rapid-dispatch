import type { Queryable } from '../db/pool';
import type { Booking, BookingPriority, BookingStatus, VehicleType } from '../entities';

/** The booking as the API returns it: the row plus hospital, vehicle, driver and requester. */
export interface BookingView {
  id: string;
  patientName: string;
  patientPhone: string;
  pickup: { locationId: number | null; address: string; lat: number; lng: number };
  hospital: { id: number; name: string; address: string; lat: number; lng: number };
  priority: BookingPriority;
  status: BookingStatus;
  vehicle: { id: string; registrationNumber: string; type: VehicleType; lat: number; lng: number } | null;
  /** The driver at assignment time (snapshot), not necessarily the vehicle's driver today. */
  driver: { id: string; name: string; phone: string } | null;
  requestedBy: { id: string; name: string };
  toPickupKm: number | null;
  toHospitalKm: number | null;
  etaMinutes: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface StatusHistoryEntry {
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  changedAt: Date;
  changedBy: { id: string; name: string } | null;
}

interface BookingViewRow {
  id: string;
  patient_name: string;
  patient_phone: string;
  pickup_location_id: number | null;
  pickup_address: string;
  pickup_lat: number;
  pickup_lng: number;
  priority: BookingPriority;
  status: BookingStatus;
  to_pickup_km: string | null; // numeric → string in pg
  to_hospital_km: string | null;
  eta_minutes: number | null;
  created_at: Date;
  updated_at: Date;
  hospital_id: number;
  hospital_name: string;
  hospital_address: string;
  hospital_lat: number;
  hospital_lng: number;
  vehicle_id: string | null;
  vehicle_registration_number: string | null;
  vehicle_type: VehicleType | null;
  vehicle_lat: number | null;
  vehicle_lng: number | null;
  driver_id: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  user_id: string;
  user_name: string;
}

const VIEW_FROM = `
  FROM bookings b
  JOIN hospitals h      ON h.id = b.hospital_id
  JOIN users u          ON u.id = b.user_id
  LEFT JOIN vehicles v  ON v.id = b.vehicle_id
  LEFT JOIN drivers d   ON d.id = b.driver_id`;

const VIEW_COLUMNS = `
  b.id, b.patient_name, b.patient_phone,
  b.pickup_location_id, b.pickup_address, b.pickup_lat, b.pickup_lng,
  b.priority, b.status, b.to_pickup_km, b.to_hospital_km, b.eta_minutes, b.created_at, b.updated_at,
  h.id AS hospital_id, h.name AS hospital_name, h.address AS hospital_address, h.lat AS hospital_lat, h.lng AS hospital_lng,
  v.id AS vehicle_id, v.registration_number AS vehicle_registration_number, v.type AS vehicle_type,
  v.lat AS vehicle_lat, v.lng AS vehicle_lng,
  d.id AS driver_id, d.name AS driver_name, d.phone AS driver_phone,
  u.id AS user_id, u.name AS user_name`;

const toNumberOrNull = (value: string | null) => (value === null ? null : Number(value));

function toView(r: BookingViewRow): BookingView {
  return {
    id: r.id,
    patientName: r.patient_name,
    patientPhone: r.patient_phone,
    pickup: { locationId: r.pickup_location_id, address: r.pickup_address, lat: r.pickup_lat, lng: r.pickup_lng },
    hospital: { id: r.hospital_id, name: r.hospital_name, address: r.hospital_address, lat: r.hospital_lat, lng: r.hospital_lng },
    priority: r.priority,
    status: r.status,
    vehicle:
      r.vehicle_id === null
        ? null
        : {
            id: r.vehicle_id,
            registrationNumber: r.vehicle_registration_number!,
            type: r.vehicle_type!,
            lat: r.vehicle_lat!,
            lng: r.vehicle_lng!,
          },
    driver: r.driver_id === null ? null : { id: r.driver_id, name: r.driver_name!, phone: r.driver_phone! },
    requestedBy: { id: r.user_id, name: r.user_name },
    toPickupKm: toNumberOrNull(r.to_pickup_km),
    toHospitalKm: toNumberOrNull(r.to_hospital_km),
    etaMinutes: r.eta_minutes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function findBookingView(db: Queryable, id: string): Promise<BookingView | null> {
  const { rows } = await db.query<BookingViewRow>(`SELECT ${VIEW_COLUMNS} ${VIEW_FROM} WHERE b.id = $1`, [id]);
  return rows[0] ? toView(rows[0]) : null;
}

export interface BookingFilters {
  /** Restrict to one requester (normal users only ever see their own bookings). */
  userId?: string;
  statuses?: BookingStatus[];
  priorities?: BookingPriority[];
  /** Matches vehicle registration number or driver name, case-insensitive, anywhere in the text. */
  search?: string;
  sort: 'recent' | 'priority';
  limit: number;
  offset: number;
}

/** Escapes LIKE wildcards so a search for "50%" means the literal text. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function listBookingViews(
  db: Queryable,
  filters: BookingFilters,
): Promise<{ rows: BookingView[]; total: number }> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  const where = (build: (placeholder: string) => string, value: unknown) => {
    params.push(value);
    conditions.push(build(`$${params.length}`));
  };

  if (filters.userId) where((p) => `b.user_id = ${p}`, filters.userId);
  if (filters.statuses) where((p) => `b.status = ANY(${p}::booking_status[])`, filters.statuses);
  if (filters.priorities) where((p) => `b.priority = ANY(${p}::booking_priority[])`, filters.priorities);
  if (filters.search) {
    where((p) => `(v.registration_number ILIKE ${p} OR d.name ILIKE ${p})`, `%${escapeLike(filters.search)}%`);
  }
  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  // booking_priority is an enum declared critical, urgent, normal, so ORDER BY priority puts critical first.
  const orderSql =
    filters.sort === 'priority' ? 'ORDER BY b.priority, b.created_at, b.id' : 'ORDER BY b.created_at DESC, b.id';

  const [page, count] = await Promise.all([
    db.query<BookingViewRow>(
      `SELECT ${VIEW_COLUMNS} ${VIEW_FROM} ${whereSql} ${orderSql}
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, filters.limit, filters.offset],
    ),
    db.query<{ total: number }>(`SELECT count(*)::int AS total ${VIEW_FROM} ${whereSql}`, params),
  ]);

  return { rows: page.rows.map(toView), total: count.rows[0]?.total ?? 0 };
}

export async function listStatusHistory(db: Queryable, bookingId: string): Promise<StatusHistoryEntry[]> {
  const { rows } = await db.query<{
    from_status: BookingStatus | null;
    to_status: BookingStatus;
    changed_at: Date;
    changed_by_id: string | null;
    changed_by_name: string | null;
  }>(
    `SELECT h.from_status, h.to_status, h.changed_at, u.id AS changed_by_id, u.name AS changed_by_name
     FROM booking_status_history h
     LEFT JOIN users u ON u.id = h.changed_by
     WHERE h.booking_id = $1
     ORDER BY h.changed_at, h.id`,
    [bookingId],
  );
  return rows.map((r) => ({
    fromStatus: r.from_status,
    toStatus: r.to_status,
    changedAt: r.changed_at,
    changedBy: r.changed_by_id === null ? null : { id: r.changed_by_id, name: r.changed_by_name! },
  }));
}

export interface NewBooking {
  userId: string;
  patientName: string;
  patientPhone: string;
  pickupLocationId: number | null;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  hospitalId: number;
  priority: BookingPriority;
}

export async function insertBooking(db: Queryable, b: NewBooking): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO bookings (user_id, patient_name, patient_phone, pickup_location_id, pickup_address,
                           pickup_lat, pickup_lng, hospital_id, priority)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id`,
    [b.userId, b.patientName, b.patientPhone, b.pickupLocationId, b.pickupAddress, b.pickupLat, b.pickupLng, b.hospitalId, b.priority],
  );
  return rows[0]!.id;
}

export async function insertStatusHistory(
  db: Queryable,
  entry: { bookingId: string; from: BookingStatus | null; to: BookingStatus; changedBy: string | null },
): Promise<void> {
  await db.query(
    `INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_by) VALUES ($1, $2, $3, $4)`,
    [entry.bookingId, entry.from, entry.to, entry.changedBy],
  );
}

/** requested → assigned, with the claimed vehicle, driver snapshot, distances and ETA. */
export async function markBookingAssigned(
  db: Queryable,
  a: { bookingId: string; vehicleId: string; driverId: string; toPickupKm: number; toHospitalKm: number; etaMinutes: number },
): Promise<void> {
  await db.query(
    `UPDATE bookings
     SET status = 'assigned', vehicle_id = $2, driver_id = $3, to_pickup_km = $4, to_hospital_km = $5, eta_minutes = $6
     WHERE id = $1 AND status = 'requested'`,
    [a.bookingId, a.vehicleId, a.driverId, a.toPickupKm, a.toHospitalKm, a.etaMinutes],
  );
}

export async function updateBookingStatus(db: Queryable, bookingId: string, status: BookingStatus): Promise<void> {
  await db.query('UPDATE bookings SET status = $2 WHERE id = $1', [bookingId, status]);
}

interface BookingRow {
  id: string;
  user_id: string;
  patient_name: string;
  patient_phone: string;
  pickup_location_id: number | null;
  pickup_address: string;
  pickup_lat: number;
  pickup_lng: number;
  hospital_id: number;
  priority: BookingPriority;
  status: BookingStatus;
  vehicle_id: string | null;
  driver_id: string | null;
  to_pickup_km: string | null;
  to_hospital_km: string | null;
  eta_minutes: number | null;
  created_at: Date;
  updated_at: Date;
}

/**
 * Reads the booking row and locks it until the transaction ends (SELECT … FOR UPDATE).
 * Any other transaction that wants to change this booking waits here, so two
 * dispatchers can't assign or advance the same booking at the same time.
 */
export async function lockBooking(db: Queryable, id: string): Promise<Booking | null> {
  const { rows } = await db.query<BookingRow>('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [id]);
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    userId: r.user_id,
    patientName: r.patient_name,
    patientPhone: r.patient_phone,
    pickupLocationId: r.pickup_location_id,
    pickupAddress: r.pickup_address,
    pickupLat: r.pickup_lat,
    pickupLng: r.pickup_lng,
    hospitalId: r.hospital_id,
    priority: r.priority,
    status: r.status,
    vehicleId: r.vehicle_id,
    driverId: r.driver_id,
    toPickupKm: toNumberOrNull(r.to_pickup_km),
    toHospitalKm: toNumberOrNull(r.to_hospital_km),
    etaMinutes: r.eta_minutes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
