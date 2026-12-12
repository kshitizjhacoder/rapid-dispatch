// Standalone notification consumer for QUEUE_DRIVER=sqs:  npm run consumer
// With the in-memory queue there is nothing to run here: the API process consumes its own events.
import { loadConfig } from '../config';
import { createEventQueue } from '../queue';
import { ConsoleSmsSender } from '../services/sms';
import { createNotificationHandler } from './notificationHandler';

function main(): void {
  const config = loadConfig();
  if (config.queue.driver !== 'sqs') {
    console.error(
      'The standalone consumer needs QUEUE_DRIVER=sqs. With the in-memory queue the API runs the consumer itself.',
    );
    process.exitCode = 1;
    return;
  }

  const queue = createEventQueue(config);
  const stop = queue.subscribe(createNotificationHandler(new ConsoleSmsSender()));
  console.log(`Notification consumer polling ${config.queue.sqs.queueUrl}`);

  const shutdown = (signal: string) => {
    console.log(`${signal} received, stopping consumer`);
    void stop().then(() => process.exit(0));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main();
