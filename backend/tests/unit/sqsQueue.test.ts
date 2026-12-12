import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
  type Message,
} from '@aws-sdk/client-sqs';
import { describe, expect, it, vi } from 'vitest';
import { SqsQueue, type SqsClientLike } from '../../src/queue';
import { assignedEvent } from '../helpers/events';

const QUEUE_URL = 'http://localhost:4566/000000000000/booking-events';

/**
 * A fake SQS: returns the given batches from ReceiveMessage one by one, then
 * waits (like long polling) until aborted. Records every command sent.
 */
function fakeSqs(batches: Message[][]): SqsClientLike & { commands: unknown[] } {
  const commands: unknown[] = [];
  return {
    commands,
    async send(command, options) {
      commands.push(command);
      if (command instanceof ReceiveMessageCommand) {
        const batch = batches.shift();
        if (batch) return { Messages: batch };
        await new Promise((_resolve, reject) => {
          options?.abortSignal?.addEventListener('abort', () => reject(new Error('aborted')));
        });
      }
      return {};
    },
  };
}

const message = (body: string, id = 'm-1'): Message => ({ MessageId: id, ReceiptHandle: `rh-${id}`, Body: body });
const quiet = { log: () => undefined, errorBackoffMs: 1 };

async function runUntilIdle(queue: SqsQueue, handler: Parameters<SqsQueue['subscribe']>[0]) {
  const stop = queue.subscribe(handler);
  await new Promise((resolve) => setTimeout(resolve, 20));
  await stop();
}

describe('SqsQueue', () => {
  it('publish sends the event as JSON with a type attribute', async () => {
    const client = fakeSqs([]);
    await new SqsQueue(client, QUEUE_URL, quiet).publish(assignedEvent());

    const [command] = client.commands as SendMessageCommand[];
    expect(command).toBeInstanceOf(SendMessageCommand);
    expect(command!.input).toEqual({
      QueueUrl: QUEUE_URL,
      MessageBody: JSON.stringify(assignedEvent()),
      MessageAttributes: { type: { DataType: 'String', StringValue: 'booking.assigned' } },
    });
  });

  it('long-polls, hands each valid event to the handler, then deletes it', async () => {
    const client = fakeSqs([[message(JSON.stringify(assignedEvent()))]]);
    const handler = vi.fn().mockResolvedValue(undefined);

    await runUntilIdle(new SqsQueue(client, QUEUE_URL, quiet), handler);

    expect(handler).toHaveBeenCalledWith(assignedEvent());
    const receive = client.commands.find((c) => c instanceof ReceiveMessageCommand) as ReceiveMessageCommand;
    expect(receive.input).toMatchObject({ QueueUrl: QUEUE_URL, WaitTimeSeconds: 20, MaxNumberOfMessages: 10 });
    const deletes = client.commands.filter((c) => c instanceof DeleteMessageCommand) as DeleteMessageCommand[];
    expect(deletes.map((d) => d.input)).toEqual([{ QueueUrl: QUEUE_URL, ReceiptHandle: 'rh-m-1' }]);
  });

  it('does NOT delete when the handler fails, so SQS redelivers it', async () => {
    const client = fakeSqs([[message(JSON.stringify(assignedEvent()))]]);
    await runUntilIdle(new SqsQueue(client, QUEUE_URL, quiet), vi.fn().mockRejectedValue(new Error('sms down')));
    expect(client.commands.some((c) => c instanceof DeleteMessageCommand)).toBe(false);
  });

  it('skips (and does not delete) a malformed message, leaving it for the dead-letter queue', async () => {
    const client = fakeSqs([[message('not json', 'bad'), message(JSON.stringify({ type: 'unknown' }), 'bad2')]]);
    const handler = vi.fn();
    await runUntilIdle(new SqsQueue(client, QUEUE_URL, quiet), handler);
    expect(handler).not.toHaveBeenCalled();
    expect(client.commands.some((c) => c instanceof DeleteMessageCommand)).toBe(false);
  });

  it('keeps polling after a receive error', async () => {
    let calls = 0;
    const client: SqsClientLike = {
      async send(command, options) {
        if (!(command instanceof ReceiveMessageCommand)) return {};
        calls += 1;
        if (calls === 1) throw new Error('network blip');
        if (calls === 2) return { Messages: [message(JSON.stringify(assignedEvent()))] };
        await new Promise((_r, reject) => options?.abortSignal?.addEventListener('abort', () => reject(new Error('aborted'))));
        return {};
      },
    };
    const handler = vi.fn().mockResolvedValue(undefined);
    await runUntilIdle(new SqsQueue(client, QUEUE_URL, quiet), handler);
    expect(handler).toHaveBeenCalledOnce();
  });
});
