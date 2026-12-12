import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
  type Message,
  type ReceiveMessageCommandOutput,
} from '@aws-sdk/client-sqs';
import { setTimeout as sleep } from 'node:timers/promises';
import type { EventHandler, EventQueue } from './EventQueue';
import { bookingEventSchema, type BookingEvent } from './events';

/** The part of SQSClient we use. Lets tests pass a fake instead of talking to AWS. */
export interface SqsClientLike {
  send(
    command: SendMessageCommand | ReceiveMessageCommand | DeleteMessageCommand,
    options?: { abortSignal?: AbortSignal },
  ): Promise<unknown>;
}

export interface SqsQueueOptions {
  /** Long polling: wait up to this long for messages (max 20). */
  waitTimeSeconds?: number;
  maxMessages?: number;
  /** Pause after a failed receive (network, credentials) before polling again. */
  errorBackoffMs?: number;
  log?: (message: string) => void;
}

/**
 * EventQueue on AWS SQS (or LocalStack via SQS_ENDPOINT).
 *
 * Consumer loop: long-poll ReceiveMessage → validate → handler → DeleteMessage.
 * A message is deleted only after the handler succeeds. If the handler throws, the
 * message becomes visible again after the queue's visibility timeout and is retried;
 * a redrive policy on the queue moves it to a dead-letter queue after N tries.
 */
export class SqsQueue implements EventQueue {
  private readonly waitTimeSeconds: number;
  private readonly maxMessages: number;
  private readonly errorBackoffMs: number;
  private readonly log: (message: string) => void;

  constructor(
    private readonly client: SqsClientLike,
    private readonly queueUrl: string,
    options: SqsQueueOptions = {},
  ) {
    this.waitTimeSeconds = options.waitTimeSeconds ?? 20;
    this.maxMessages = options.maxMessages ?? 10;
    this.errorBackoffMs = options.errorBackoffMs ?? 5_000;
    this.log = options.log ?? ((message) => console.error(message));
  }

  async publish(event: BookingEvent): Promise<void> {
    await this.client.send(
      new SendMessageCommand({
        QueueUrl: this.queueUrl,
        MessageBody: JSON.stringify(event),
        MessageAttributes: { type: { DataType: 'String', StringValue: event.type } },
      }),
    );
  }

  subscribe(handler: EventHandler): () => Promise<void> {
    const abort = new AbortController();

    const loop = (async () => {
      while (!abort.signal.aborted) {
        let messages: Message[] = [];
        try {
          const output = (await this.client.send(
            new ReceiveMessageCommand({
              QueueUrl: this.queueUrl,
              MaxNumberOfMessages: this.maxMessages,
              WaitTimeSeconds: this.waitTimeSeconds,
            }),
            { abortSignal: abort.signal },
          )) as ReceiveMessageCommandOutput;
          messages = output.Messages ?? [];
        } catch (err) {
          if (abort.signal.aborted) break;
          this.log(`[sqs] receive failed, retrying in ${this.errorBackoffMs} ms: ${String(err)}`);
          await sleep(this.errorBackoffMs, undefined, { signal: abort.signal }).catch(() => undefined);
          continue;
        }
        for (const message of messages) await this.handleMessage(message, handler);
      }
    })();

    return async () => {
      abort.abort();
      await loop;
    };
  }

  private async handleMessage(message: Message, handler: EventHandler): Promise<void> {
    let event;
    try {
      event = bookingEventSchema.parse(JSON.parse(message.Body ?? ''));
    } catch {
      // Not deleted: the queue's redrive policy will move it to the dead-letter queue.
      this.log(`[sqs] message ${message.MessageId} is not a valid booking event; leaving it for the DLQ`);
      return;
    }

    try {
      await handler(event);
    } catch (err) {
      this.log(`[sqs] handler failed for ${event.type} ${event.eventId}; it will be redelivered: ${String(err)}`);
      return;
    }

    await this.client.send(new DeleteMessageCommand({ QueueUrl: this.queueUrl, ReceiptHandle: message.ReceiptHandle }));
  }
}
