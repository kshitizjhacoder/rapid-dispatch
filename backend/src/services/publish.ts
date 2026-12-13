import type { BookingEvent, EventQueue } from '../queue';

/**
 * Publishes after the database transaction has committed, so we never announce a change
 * that was rolled back. A failed publish is logged but does not fail the request: the
 * booking change is already saved.
 *
 * Known gap: if the process dies between COMMIT and publish, the event is lost.
 * The fix is a transactional outbox (write the event in the same transaction, relay it later).
 */
export async function publishAfterCommit(queue: EventQueue, event: BookingEvent): Promise<void> {
  try {
    await queue.publish(event);
  } catch (err) {
    console.error(`[events] failed to publish ${event.type} for booking ${event.bookingId}:`, err);
  }
}
