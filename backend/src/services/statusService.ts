import type { Pool } from 'pg';
import { withTransaction } from '../db/pool';
import { allowedTransitions, canTransition } from '../domain/statusMachine';
import { tripEndEffect } from '../domain/tripEnd';
import type { BookingStatus } from '../entities';
import { conflict, forbidden } from '../http/errors';
import type { AuthUser } from '../middleware/auth';
import {
  findBookingView,
  insertStatusHistory,
  lockBooking,
  updateBookingStatus,
  type BookingView,
} from '../repositories/bookingRepo';
import { findHospitalById } from '../repositories/lookupRepo';
import { releaseVehicle } from '../repositories/vehicleRepo';
import { bookingCompletedEvent, type EventQueue } from '../queue';
import { bookingNotFound, canView } from './bookingService';
import { publishAfterCommit } from './publish';

export class StatusService {
  constructor(
    private readonly pool: Pool,
    private readonly events: EventQueue,
  ) {}

  /**
   * Moves a booking to `to`, which must be its next status or 'cancelled'.
   * - Admins can make any legal move.
   * - A user can only cancel their own booking while it is still 'requested'.
   * - 'assigned' is only reachable through POST /bookings/:id/assign (it needs a vehicle).
   * On completed/cancelled the vehicle is released in the same transaction.
   */
  async change(bookingId: string, to: BookingStatus, actor: AuthUser): Promise<BookingView> {
    await withTransaction(this.pool, async (tx) => {
      // Row lock: a parallel change of the same booking waits, then sees the new status.
      const booking = await lockBooking(tx, bookingId);
      if (!booking || !canView(actor, booking)) throw bookingNotFound();
      const from = booking.status;

      if (!canTransition(from, to)) {
        throw conflict('INVALID_TRANSITION', `A booking cannot move from ${from} to ${to}`, {
          from,
          to,
          allowed: allowedTransitions(from).filter((s) => s !== 'assigned'),
        });
      }
      if (to === 'assigned') {
        throw conflict('USE_ASSIGN_ENDPOINT', 'Assign an ambulance with POST /bookings/:id/assign', { from, to });
      }
      if (actor.role !== 'admin' && !(to === 'cancelled' && from === 'requested')) {
        throw forbidden('Only a dispatcher can update this booking. You can cancel it only before an ambulance is assigned.');
      }

      await updateBookingStatus(tx, bookingId, to);
      await insertStatusHistory(tx, { bookingId, from, to, changedBy: actor.id });

      if ((to === 'completed' || to === 'cancelled') && booking.vehicleId) {
        const hospital = (await findHospitalById(tx, booking.hospitalId))!;
        const effect = tripEndEffect({
          from,
          to,
          hasVehicle: true,
          toPickupKm: booking.toPickupKm,
          toHospitalKm: booking.toHospitalKm,
          pickup: { lat: booking.pickupLat, lng: booking.pickupLng },
          hospital,
        });
        if (effect.releaseVehicle) {
          await releaseVehicle(tx, {
            vehicleId: booking.vehicleId,
            addOdometerKm: effect.addOdometerKm,
            newPosition: effect.newPosition,
          });
        }
      }
    });

    const updated = (await findBookingView(this.pool, bookingId))!;
    if (to === 'completed') await publishAfterCommit(this.events, bookingCompletedEvent(updated));
    return updated;
  }
}
