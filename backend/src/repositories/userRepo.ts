import type { Queryable } from '../db/pool';
import type { User, UserRole } from '../entities';

interface UserRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  location_id: number;
  role: UserRole;
  phone_verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const COLUMNS = 'id, name, email, phone, address, location_id, role, phone_verified_at, created_at, updated_at';

function toUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    address: row.address,
    locationId: row.location_id,
    role: row.role,
    phoneVerifiedAt: row.phone_verified_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function findUserById(db: Queryable, id: string): Promise<User | null> {
  const { rows } = await db.query<UserRow>(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]);
  return rows[0] ? toUser(rows[0]) : null;
}

export async function findUserByPhone(db: Queryable, phone: string): Promise<User | null> {
  const { rows } = await db.query<UserRow>(`SELECT ${COLUMNS} FROM users WHERE phone = $1`, [phone]);
  return rows[0] ? toUser(rows[0]) : null;
}

/** Which of phone / email are already registered (email compared case-insensitively). */
export async function findTakenIdentifiers(
  db: Queryable,
  phone: string,
  email: string,
): Promise<{ phone: boolean; email: boolean }> {
  const { rows } = await db.query<{ phone_taken: boolean; email_taken: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM users WHERE phone = $1)               AS phone_taken,
            EXISTS (SELECT 1 FROM users WHERE lower(email) = lower($2)) AS email_taken`,
    [phone, email],
  );
  return { phone: rows[0]?.phone_taken ?? false, email: rows[0]?.email_taken ?? false };
}

export interface NewUser {
  name: string;
  email: string;
  phone: string;
  address: string;
  locationId: number;
}

/** Always creates role 'user'. Admins are only created by the seed. */
export async function insertUser(db: Queryable, user: NewUser): Promise<User> {
  const { rows } = await db.query<UserRow>(
    `INSERT INTO users (name, email, phone, address, location_id, role)
     VALUES ($1, $2, $3, $4, $5, 'user')
     RETURNING ${COLUMNS}`,
    [user.name, user.email, user.phone, user.address, user.locationId],
  );
  return toUser(rows[0]!);
}

/** Sets phone_verified_at the first time only. */
export async function markPhoneVerified(db: Queryable, id: string): Promise<User | null> {
  const { rows } = await db.query<UserRow>(
    `UPDATE users SET phone_verified_at = COALESCE(phone_verified_at, now())
     WHERE id = $1
     RETURNING ${COLUMNS}`,
    [id],
  );
  return rows[0] ? toUser(rows[0]) : null;
}
