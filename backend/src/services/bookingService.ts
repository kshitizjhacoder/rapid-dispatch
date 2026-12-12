import type { Pool } from 'pg';
import { withTransaction } from '../db/pool';
import { badRequest, notFound } from '../http/errors';
import type { AuthUser } from '../middleware/auth';
import {
  findBookingView,
  insertBooking,
  insertStatusHistory,
  listBookingViews,
  listStatusHistory,
  type BookingView,
  type StatusHistoryEntry,
} from '../repositories/bookingRepo';
import { findHospitalById, findLocationById } from '../repositories/lookupRepo';
import type { CreateBookingInput, ListBookingsQuery } from '../validation/bookings';

export interface BookingPage {
  data: BookingView[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type BookingDetail = BookingView & { history: StatusHistoryEntry[] };

export function bookingNotFound() {
  return notFound('BOOKING_NOT_FOUND', 'Booking not found');
}

/** Admins see everything; a normal user only their own bookings. */
export function canView(actor: AuthUser, booking: { requestedBy: { id: string } } | { userId: string }): boolean {
  const ownerId = 'userId' in booking ? booking.userId : booking.requestedBy.id;
  return actor.role === 'admin' || ownerId === actor.id;
}

export class BookingService {
  constructor(private readonly pool: Pool) {}

  /** Creates a 'requested' booking and its first history row, in one transaction. */
  async create(input: CreateBookingInput, actor: AuthUser): Promise<BookingView> {
    const id = await withTransaction(this.pool, async (tx) => {
      const hospital = await findHospitalById(tx, input.hospitalId);
      if (!hospital) {
        throw badRequest('INVALID_HOSPITAL', 'The selected hospital does not exist', [
          { field: 'hospitalId', message: 'Unknown hospital' },
        ]);
      }

      let pickup: { locationId: number | null; address: string; lat: number; lng: number };
      if ('locationId' in input.pickup) {
        const location = await findLocationById(tx, input.pickup.locationId);
        if (!location) {
          throw badRequest('INVALID_LOCATION', 'The selected pickup area does not exist', [
            { field: 'pickup.locationId', message: 'Unknown location' },
          ]);
        }
        pickup = { locationId: location.id, address: location.address, lat: location.lat, lng: location.lng };
      } else {
        pickup = { locationId: null, ...input.pickup };
      }

      const bookingId = await insertBooking(tx, {
        userId: actor.id,
        patientName: input.patientName,
        patientPhone: input.patientPhone,
        pickupLocationId: pickup.locationId,
        pickupAddress: pickup.address,
        pickupLat: pickup.lat,
        pickupLng: pickup.lng,
        hospitalId: hospital.id,
        priority: input.priority,
      });
      await insertStatusHistory(tx, { bookingId, from: null, to: 'requested', changedBy: actor.id });
      return bookingId;
    });

    return (await findBookingView(this.pool, id))!;
  }

  async list(query: ListBookingsQuery, actor: AuthUser): Promise<BookingPage> {
    const { rows, total } = await listBookingViews(this.pool, {
      ...(actor.role === 'admin' ? {} : { userId: actor.id }),
      ...(query.status ? { statuses: query.status } : {}),
      ...(query.priority ? { priorities: query.priority } : {}),
      ...(query.q ? { search: query.q } : {}),
      sort: query.sort,
      limit: query.limit,
      offset: (query.page - 1) * query.limit,
    });
    return { data: rows, page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) };
  }

  /** 404 (not 403) for someone else's booking, so ids of other people's bookings aren't confirmed. */
  async get(id: string, actor: AuthUser): Promise<BookingDetail> {
    const booking = await findBookingView(this.pool, id);
    if (!booking || !canView(actor, booking)) throw bookingNotFound();
    return { ...booking, history: await listStatusHistory(this.pool, id) };
  }
}
