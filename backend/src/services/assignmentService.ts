import type { Pool } from 'pg';
import { withTransaction, type Queryable } from '../db/pool';
import { roadKm } from '../domain/geo';
import { isAlsFallback, rankVehicles, type RankedVehicle } from '../domain/ranking';
import type { Booking, BookingPriority, VehicleType } from '../entities';
import { conflict, HttpError, notFound } from '../http/errors';
import type { AuthUser } from '../middleware/auth';
import {
  findBookingView,
  insertStatusHistory,
  lockBooking,
  markBookingAssigned,
  type BookingView,
} from '../repositories/bookingRepo';
import { findHospitalById } from '../repositories/lookupRepo';
import {
  claimVehicle,
  listDispatchCandidates,
  vehicleExists,
  type DispatchCandidate,
} from '../repositories/vehicleRepo';
import { bookingAssignedEvent, type EventQueue } from '../queue';
import { bookingNotFound } from './bookingService';
import { publishAfterCommit } from './publish';

export interface Suggestion {
  vehicle: { id: string; registrationNumber: string; type: VehicleType; lat: number; lng: number };
  driver: { id: string; name: string; phone: string };
  distanceKm: number;
  etaMinutes: number;
  /** A critical booking is getting a BLS because no ALS is free. */
  alsFallback: boolean;
}

function toSuggestion(priority: BookingPriority, r: RankedVehicle<DispatchCandidate>): Suggestion {
  const v = r.vehicle;
  return {
    vehicle: { id: v.id, registrationNumber: v.registrationNumber, type: v.type, lat: v.lat, lng: v.lng },
    driver: v.driver!, // ranking only keeps vehicles with a driver
    distanceKm: r.distanceKm,
    etaMinutes: r.etaMinutes,
    alsFallback: isAlsFallback(priority, v),
  };
}

function notAssignable(status: string): HttpError {
  return conflict('BOOKING_NOT_ASSIGNABLE', `Only requested bookings can be assigned (this one is ${status})`, {
    currentStatus: status,
  });
}

export class AssignmentService {
  constructor(
    private readonly pool: Pool,
    private readonly events: EventQueue,
  ) {}

  /** The single best ambulance for a requested booking, or null if none is free. Read-only. */
  async suggest(bookingId: string): Promise<{ bookingId: string; suggestion: Suggestion | null }> {
    const booking = await findBookingView(this.pool, bookingId);
    if (!booking) throw bookingNotFound();
    if (booking.status !== 'requested') throw notAssignable(booking.status);
    return { bookingId, suggestion: await this.bestFor(booking.priority, booking.pickup) };
  }

  /**
   * Assigns an ambulance to a requested booking.
   * - vehicleId given: the admin confirmed that vehicle (normally the suggestion).
   * - vehicleId omitted: the nearest suitable vehicle, falling through to the next
   *   one if a parallel request claims it first.
   *
   * One transaction: lock booking → claim vehicle → update booking → history row.
   */
  async assign(bookingId: string, vehicleId: string | undefined, actor: AuthUser): Promise<BookingView> {
    try {
      await withTransaction(this.pool, async (tx) => {
        const booking = await lockBooking(tx, bookingId);
        if (!booking) throw bookingNotFound();
        if (booking.status !== 'requested') throw notAssignable(booking.status);

        const pickup = { lat: booking.pickupLat, lng: booking.pickupLng };
        const ranked = rankVehicles(booking.priority, pickup, await listDispatchCandidates(tx));
        const targets = vehicleId ? await this.confirmedTarget(tx, booking, ranked, vehicleId) : ranked;

        for (const target of targets) {
          const claimed = await claimVehicle(tx, target.vehicle.id);
          if (!claimed) continue; // taken a moment ago by another dispatcher: try the next one

          const hospital = (await findHospitalById(tx, booking.hospitalId))!;
          await markBookingAssigned(tx, {
            bookingId,
            vehicleId: target.vehicle.id,
            driverId: claimed.driverId,
            toPickupKm: target.distanceKm,
            toHospitalKm: roadKm(pickup, hospital),
            etaMinutes: target.etaMinutes,
          });
          await insertStatusHistory(tx, { bookingId, from: 'requested', to: 'assigned', changedBy: actor.id });
          return;
        }

        throw vehicleId
          ? vehicleUnavailable(vehicleId)
          : conflict('NO_AMBULANCE_AVAILABLE', 'No ambulance is available right now. Please try again shortly.');
      });
    } catch (err) {
      // Give the dispatcher the next best option so they can confirm again straight away.
      if (err instanceof HttpError && err.code === 'VEHICLE_UNAVAILABLE') {
        const booking = await findBookingView(this.pool, bookingId);
        const suggestion = booking ? await this.bestFor(booking.priority, booking.pickup) : null;
        throw new HttpError(err.status, err.code, err.message, { vehicleId, suggestion });
      }
      throw err;
    }

    const assigned = (await findBookingView(this.pool, bookingId))!;
    await publishAfterCommit(this.events, bookingAssignedEvent(assigned));
    return assigned;
  }

  /** Checks an admin-chosen vehicle: it must exist, be dispatchable and respect the ALS rule. */
  private async confirmedTarget(
    tx: Queryable,
    booking: Booking,
    ranked: RankedVehicle<DispatchCandidate>[],
    vehicleId: string,
  ): Promise<RankedVehicle<DispatchCandidate>[]> {
    const chosen = ranked.find((r) => r.vehicle.id === vehicleId);
    if (!chosen) {
      if (!(await vehicleExists(tx, vehicleId))) throw notFound('VEHICLE_NOT_FOUND', 'Vehicle not found');
      throw vehicleUnavailable(vehicleId);
    }
    const alsFree = ranked.some((r) => r.vehicle.type === 'ALS');
    if (booking.priority === 'critical' && chosen.vehicle.type !== 'ALS' && alsFree) {
      throw conflict('ALS_REQUIRED', 'Critical bookings must get an ALS ambulance while one is available', {
        suggestion: toSuggestion(booking.priority, ranked[0]!),
      });
    }
    return [chosen];
  }

  private async bestFor(priority: BookingPriority, pickup: { lat: number; lng: number }): Promise<Suggestion | null> {
    const [best] = rankVehicles(priority, pickup, await listDispatchCandidates(this.pool));
    return best ? toSuggestion(priority, best) : null;
  }
}

function vehicleUnavailable(vehicleId: string): HttpError {
  return conflict('VEHICLE_UNAVAILABLE', 'That ambulance is no longer available. Please choose another.', { vehicleId });
}
