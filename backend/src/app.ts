import cors from 'cors';
import express, { type Express, type RequestHandler } from 'express';
import type { Pool } from 'pg';
import type { Config } from './config';
import { errorHandler, notFoundHandler } from './http/errors';
import { healthRouter } from './routes/health';

export interface AppDeps {
  config: Config;
  pool: Pool;
  /** Log one line per request. Off in tests to keep output clean. */
  logRequests?: boolean;
}

const requestLogger: RequestHandler = (req, res, next) => {
  const started = Date.now();
  res.on('finish', () => {
    console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - started} ms)`);
  });
  next();
};

/**
 * Builds the Express app from its dependencies. No listening, no global state:
 * tests call createApp() with a test database and drive it with supertest.
 */
export function createApp(deps: AppDeps): Express {
  const { config, pool } = deps;
  const app = express();

  app.disable('x-powered-by');
  if (deps.logRequests) app.use(requestLogger);
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '100kb' }));

  app.use(healthRouter(pool));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
