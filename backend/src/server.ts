import { createApp } from './app';
import { loadConfig } from './config';
import { createPool } from './db/pool';

function main(): void {
  const config = loadConfig();
  const pool = createPool(config.databaseUrl);
  const app = createApp({ config, pool, logRequests: true });

  const server = app.listen(config.port, () => {
    console.log(`RapidDispatch API listening on http://localhost:${config.port} (${config.env})`);
  });

  // Graceful shutdown: stop accepting requests, finish in-flight ones, close the pool.
  const shutdown = (signal: string) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main();
