import cors from 'cors';
import express, { type Express, type RequestHandler } from 'express';
import type { Pool } from 'pg';
import type { Config } from './config';
import { errorHandler, notFoundHandler } from './http/errors';
import { requireAuth } from './middleware/auth';
import type { EventQueue } from './queue';
import { assignmentRouter } from './routes/assignment';
import { authRouter } from './routes/auth';
import { bookingsRouter } from './routes/bookings';
import { healthRouter } from './routes/health';
import { lookupsRouter } from './routes/lookups';
import { statusRouter } from './routes/status';
import { summaryRouter } from './routes/summary';
import { vehiclesRouter } from './routes/vehicles';
import { AssignmentService } from './services/assignmentService';
import { AuthService } from './services/authService';
import { BookingService } from './services/bookingService';
import { ConsoleSmsSender, type SmsSender } from './services/sms';
import { StatusService } from './services/statusService';

export interface AppDeps {
  config: Config;
  pool: Pool;
  /** Where booking events go. The caller decides who consumes them (see server.ts). */
  eventQueue: EventQueue;
  /** Defaults to ConsoleSmsSender. Tests pass a fake to read the codes. */
  smsSender?: SmsSender;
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
  const smsSender = deps.smsSender ?? new ConsoleSmsSender();
  const authService = new AuthService(pool, config, smsSender);
  const bookingService = new BookingService(pool);
  const assignmentService = new AssignmentService(pool, deps.eventQueue);
  const statusService = new StatusService(pool, deps.eventQueue);
  const authenticated = requireAuth(config.jwt.secret);

  const app = express();
  app.disable('x-powered-by');
  if (deps.logRequests) app.use(requestLogger);
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '100kb' }));

  app.use(healthRouter(pool));
  app.use(lookupsRouter(pool));
  app.use(authRouter(authService, authenticated));
  app.use(bookingsRouter(bookingService, authenticated));
  app.use(assignmentRouter(assignmentService, authenticated));
  app.use(statusRouter(statusService, authenticated));
  app.use(vehiclesRouter(pool, authenticated));
  app.use(summaryRouter(pool, authenticated));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
