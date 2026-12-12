import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { BOOKING_STATUSES } from '../entities';
import type { StatusService } from '../services/statusService';
import { idParamsSchema } from '../validation/bookings';

const changeStatusSchema = z.strictObject({
  status: z.enum(BOOKING_STATUSES),
});

/**
 * PATCH /bookings/:id/status   { status } → the next status or 'cancelled'
 *   200 updated booking · 400 bad body · 403 not allowed · 404 not found · 409 invalid move
 */
export function statusRouter(status: StatusService, requireAuth: RequestHandler): Router {
  const router = Router();

  router.patch('/bookings/:id/status', requireAuth, async (req, res) => {
    const { id } = idParamsSchema.parse(req.params);
    const body = changeStatusSchema.parse(req.body);
    res.json(await status.change(id, body.status, req.auth!));
  });

  return router;
}
