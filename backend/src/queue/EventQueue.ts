import type { BookingEvent } from './events';

export type EventHandler = (event: BookingEvent) => Promise<void>;

/**
 * The only thing the booking services know about messaging.
 * Implementations: InMemoryQueue (default, no infrastructure) and SqsQueue (AWS SQS / LocalStack).
 *
 * Semantics follow SQS: one consumer handles each event, delivery is at least once,
 * and a failed handler means the event is retried.
 */
export interface EventQueue {
  publish(event: BookingEvent): Promise<void>;
  /** Starts delivering events to the handler. Resolves the returned function once stopped. */
  subscribe(handler: EventHandler): () => Promise<void>;
}
