import { Router, type RequestHandler } from 'express';
import type { BookingService } from '../services/bookingService';
import { createBookingSchema, idParamsSchema, listBookingsQuerySchema } from '../validation/bookings';

/**
 * POST /bookings       create (user or admin)                     201
 * GET  /bookings       list: own (user) or all (admin)            200
 *                      ?status=a,b &priority=a,b &q= &page= &limit= &sort=recent|priority
 * GET  /bookings/:id   one booking + status history               200
 */
export function bookingsRouter(bookings: BookingService, requireAuth: RequestHandler): Router {
  const router = Router();
  router.use('/bookings', requireAuth);

  router.post('/bookings', async (req, res) => {
    const input = createBookingSchema.parse(req.body);
    res.status(201).json(await bookings.create(input, req.auth!));
  });

  router.get('/bookings', async (req, res) => {
    const query = listBookingsQuerySchema.parse(req.query);
    res.json(await bookings.list(query, req.auth!));
  });

  router.get('/bookings/:id', async (req, res) => {
    const { id } = idParamsSchema.parse(req.params);
    res.json(await bookings.get(id, req.auth!));
  });

  return router;
}
