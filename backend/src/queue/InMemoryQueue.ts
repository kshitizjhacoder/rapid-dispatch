import { setTimeout as sleep } from 'node:timers/promises';
import type { EventHandler, EventQueue } from './EventQueue';
import type { BookingEvent } from './events';

export interface InMemoryQueueOptions {
  /** Attempts per event before it goes to deadLetters. */
  maxAttempts?: number;
  /** Wait before retry n is retryDelayMs × n. */
  retryDelayMs?: number;
  log?: (message: string) => void;
}

/**
 * A queue inside the API process. Good for local runs and tests; the trade-off is that
 * events not yet handled are lost if the process stops (SqsQueue doesn't have that problem).
 *
 * - publish() returns immediately; the handler runs later, never inside the caller's request.
 * - Events published before anyone subscribes wait in a backlog.
 * - Events are JSON-copied, so the handler sees exactly what SQS would deliver.
 * - A failing handler is retried; after maxAttempts the event is kept in deadLetters.
 */
export class InMemoryQueue implements EventQueue {
  readonly deadLetters: { event: BookingEvent; error: unknown }[] = [];
  private readonly backlog: BookingEvent[] = [];
  private readonly inFlight = new Set<Promise<void>>();
  private handler: EventHandler | null = null;
  private readonly maxAttempts: number;
  private readonly retryDelayMs: number;
  private readonly log: (message: string) => void;

  constructor(options: InMemoryQueueOptions = {}) {
    this.maxAttempts = options.maxAttempts ?? 3;
    this.retryDelayMs = options.retryDelayMs ?? 200;
    this.log = options.log ?? ((message) => console.error(message));
  }

  async publish(event: BookingEvent): Promise<void> {
    const copy = JSON.parse(JSON.stringify(event)) as BookingEvent;
    if (this.handler) this.dispatch(copy);
    else this.backlog.push(copy);
  }

  subscribe(handler: EventHandler): () => Promise<void> {
    if (this.handler) throw new Error('InMemoryQueue already has a consumer');
    this.handler = handler;
    for (const event of this.backlog.splice(0)) this.dispatch(event);
    return async () => {
      this.handler = null;
      await this.drain();
    };
  }

  /** Resolves when every event handed to the consumer has been handled (or dead-lettered). */
  async drain(): Promise<void> {
    while (this.inFlight.size > 0) await Promise.allSettled([...this.inFlight]);
  }

  /** Events waiting for a consumer. */
  get pending(): number {
    return this.backlog.length;
  }

  /**
   * Hands the event to the current consumer. The delivery keeps that handler even if the
   * consumer stops meanwhile, so a graceful stop() finishes work already started.
   */
  private dispatch(event: BookingEvent): void {
    const handler = this.handler!;
    const delivery = this.deliver(event, handler).finally(() => this.inFlight.delete(delivery));
    this.inFlight.add(delivery);
  }

  private async deliver(event: BookingEvent, handler: EventHandler): Promise<void> {
    await new Promise((resolve) => setImmediate(resolve)); // run after the publisher's code has finished

    for (let attempt = 1; ; attempt++) {
      try {
        await handler(event);
        return;
      } catch (error) {
        if (attempt >= this.maxAttempts) {
          this.deadLetters.push({ event, error });
          this.log(`[queue] ${event.type} ${event.eventId} failed ${attempt} times, moved to dead letters: ${String(error)}`);
          return;
        }
        await sleep(this.retryDelayMs * attempt);
      }
    }
  }
}
