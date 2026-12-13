import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { requireRole } from '../middleware/auth';
import type { AssignmentService } from '../services/assignmentService';
import { idParamsSchema } from '../validation/bookings';

const assignBodySchema = z.strictObject({
  /** The vehicle the admin confirmed. Omit to take the nearest suitable one. */
  vehicleId: z.guid({ message: 'Must be a valid id' }).optional(),
});

/**
 * GET  /bookings/:id/suggestion   nearest suitable ambulance (admin)       200
 * POST /bookings/:id/assign       { vehicleId? } → assign (admin)          200
 */
export function assignmentRouter(assignment: AssignmentService, requireAuth: RequestHandler): Router {
  const router = Router();
  const adminOnly = [requireAuth, requireRole('admin')];

  router.get('/bookings/:id/suggestion', ...adminOnly, async (req, res) => {
    const { id } = idParamsSchema.parse(req.params);
    res.json(await assignment.suggest(id));
  });

  router.post('/bookings/:id/assign', ...adminOnly, async (req, res) => {
    const { id } = idParamsSchema.parse(req.params);
    // Express 5 leaves req.body undefined when no body is sent; an empty body means "nearest".
    const { vehicleId } = assignBodySchema.parse(req.body ?? {});
    res.json(await assignment.assign(id, vehicleId, req.auth!));
  });

  return router;
}
