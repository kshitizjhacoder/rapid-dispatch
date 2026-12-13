import { describe, expect, it, vi } from 'vitest';
import { InMemoryQueue, type BookingEvent } from '../../src/queue';
import { assignedEvent, completedEvent } from '../helpers/events';

const quietQueue = (maxAttempts = 3) => new InMemoryQueue({ maxAttempts, retryDelayMs: 1, log: () => undefined });

describe('InMemoryQueue', () => {
  it('delivers asynchronously: publish returns before the handler runs', async () => {
    const queue = quietQueue();
    const handled: string[] = [];
    queue.subscribe(async (e) => {
      handled.push(e.eventId);
    });

    await queue.publish(assignedEvent());
    expect(handled).toEqual([]); // not inside publish()

    await queue.drain();
    expect(handled).toEqual(['evt-1']);
  });

  it('keeps events published before a consumer subscribes, then delivers them in order', async () => {
    const queue = quietQueue();
    await queue.publish(assignedEvent({ eventId: 'a' }));
    await queue.publish(completedEvent({ eventId: 'b' }));
    expect(queue.pending).toBe(2);

    const handled: string[] = [];
    queue.subscribe(async (e) => {
      handled.push(e.eventId);
    });
    await queue.drain();
    expect(handled).toEqual(['a', 'b']);
    expect(queue.pending).toBe(0);
  });

  it('hands the consumer a JSON copy, like a real queue would', async () => {
    const queue = quietQueue();
    let received: BookingEvent | undefined;
    queue.subscribe(async (e) => {
      received = e;
    });

    const event = assignedEvent();
    await queue.publish(event);
    event.patientName = 'changed after publish';
    await queue.drain();

    expect(received).toEqual(assignedEvent());
    expect(received).not.toBe(event);
  });

  it('retries a failing handler and succeeds', async () => {
    const queue = quietQueue(3);
    const handler = vi.fn().mockRejectedValueOnce(new Error('sms down')).mockResolvedValueOnce(undefined);
    queue.subscribe(handler);

    await queue.publish(assignedEvent());
    await queue.drain();

    expect(handler).toHaveBeenCalledTimes(2);
    expect(queue.deadLetters).toEqual([]);
  });

  it('moves an event to deadLetters after maxAttempts', async () => {
    const queue = quietQueue(3);
    const handler = vi.fn().mockRejectedValue(new Error('always fails'));
    queue.subscribe(handler);

    await queue.publish(assignedEvent());
    await queue.drain();

    expect(handler).toHaveBeenCalledTimes(3);
    expect(queue.deadLetters).toHaveLength(1);
    expect(queue.deadLetters[0]!.event.eventId).toBe('evt-1');
  });

  it('stop() waits for in-flight work; later events wait for the next consumer', async () => {
    const queue = quietQueue();
    const first = vi.fn().mockResolvedValue(undefined);
    const stop = queue.subscribe(first);
    await queue.publish(assignedEvent({ eventId: 'x' }));
    await stop();
    expect(first).toHaveBeenCalledOnce();

    await queue.publish(assignedEvent({ eventId: 'y' }));
    expect(queue.pending).toBe(1);

    const second = vi.fn().mockResolvedValue(undefined);
    queue.subscribe(second);
    await queue.drain();
    expect(second).toHaveBeenCalledWith(expect.objectContaining({ eventId: 'y' }));
  });

  it('allows only one consumer at a time (SQS-style: each event handled once)', () => {
    const queue = quietQueue();
    queue.subscribe(async () => undefined);
    expect(() => queue.subscribe(async () => undefined)).toThrow(/already has a consumer/);
  });
});
