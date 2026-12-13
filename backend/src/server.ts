import { createApp } from './app';
import { loadConfig } from './config';
import { createNotificationHandler } from './consumer/notificationHandler';
import { createPool } from './db/pool';
import { createEventQueue } from './queue';
import { ConsoleSmsSender } from './services/sms';

function main(): void {
  const config = loadConfig();
  const pool = createPool(config.databaseUrl);
  const sms = new ConsoleSmsSender();
  const eventQueue = createEventQueue(config);

  // In-memory queue: events never leave this process, so the API consumes them itself.
  // SQS: a separate `npm run consumer` process does it (and can scale on its own).
  let stopConsumer: () => Promise<void> = async () => undefined;
  if (config.queue.driver === 'memory') {
    stopConsumer = eventQueue.subscribe(createNotificationHandler(sms));
  }

  const app = createApp({ config, pool, eventQueue, smsSender: sms, logRequests: true });

  const server = app.listen(config.port, () => {
    console.log(`RapidDispatch API listening on http://localhost:${config.port} (${config.env})`);
    console.log(
      config.queue.driver === 'memory'
        ? 'Events: in-memory queue, notification consumer running in this process'
        : `Events: SQS ${config.queue.sqs.queueUrl}; run the consumer with \`npm run consumer\``,
    );
  });

  // Graceful shutdown: stop accepting requests, finish in-flight ones and queued
  // notifications, then close the pool.
  const shutdown = (signal: string) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => {
      stopConsumer()
        .then(() => pool.end())
        .finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main();
