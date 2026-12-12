import { SQSClient } from '@aws-sdk/client-sqs';
import type { Config } from '../config';
import type { EventQueue } from './EventQueue';
import { InMemoryQueue } from './InMemoryQueue';
import { SqsQueue } from './SqsQueue';

export type { EventHandler, EventQueue } from './EventQueue';
export * from './events';
export { InMemoryQueue } from './InMemoryQueue';
export { SqsQueue, type SqsClientLike } from './SqsQueue';

/** QUEUE_DRIVER=memory (default) or sqs. Nothing else in the app knows which one is used. */
export function createEventQueue(config: Config): EventQueue {
  if (config.queue.driver === 'memory') return new InMemoryQueue();

  const { queueUrl, region, endpoint } = config.queue.sqs;
  // Credentials come from the standard AWS chain (env vars, profile, IAM role).
  const client = new SQSClient({ region, ...(endpoint ? { endpoint } : {}) });
  return new SqsQueue(client, queueUrl!);
}
