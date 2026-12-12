import { Router, type RequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { VEHICLE_AVAILABILITIES, VEHICLE_CONDITIONS, VEHICLE_TYPES } from '../entities';
import { conflict, notFound } from '../http/errors';
import { requireRole } from '../middleware/auth';
import { listVehicles, setVehicleCondition, type VehicleView } from '../repositories/vehicleRepo';
import { idParamsSchema } from '../validation/bookings';

const listQuerySchema = z.object({
  availability: z.enum(VEHICLE_AVAILABILITIES).optional(),
  condition: z.enum(VEHICLE_CONDITIONS).optional(),
  type: z.enum(VEHICLE_TYPES).optional(),
});

const conditionBodySchema = z.strictObject({ condition: z.enum(VEHICLE_CONDITIONS) });

function summarize(vehicles: VehicleView[]) {
  const count = (status: VehicleView['mapStatus']) => vehicles.filter((v) => v.mapStatus === status).length;
  return { total: vehicles.length, available: count('available'), busy: count('busy'), breakdown: count('breakdown') };
}

/**
 * GET   /vehicles                 fleet for the map, with counts (admin)
 * GET   /ambulances               same list; the name used in the brief
 * PATCH /vehicles/:id/condition   { condition: active | breakdown } (admin, vehicle must not be busy)
 */
export function vehiclesRouter(pool: Pool, requireAuth: RequestHandler): Router {
  const router = Router();
  const adminOnly = [requireAuth, requireRole('admin')];

  const list: RequestHandler = async (req, res) => {
    const filters = listQuerySchema.parse(req.query);
    const vehicles = await listVehicles(pool, filters);
    res.json({ data: vehicles, summary: summarize(vehicles) });
  };
  router.get('/vehicles', ...adminOnly, list);
  router.get('/ambulances', ...adminOnly, list);

  router.patch('/vehicles/:id/condition', ...adminOnly, async (req, res) => {
    const { id } = idParamsSchema.parse(req.params);
    const { condition } = conditionBodySchema.parse(req.body);

    const result = await setVehicleCondition(pool, id, condition);
    if (result === 'not_found') throw notFound('VEHICLE_NOT_FOUND', 'Vehicle not found');
    if (result === 'busy') {
      throw conflict('VEHICLE_BUSY', 'This vehicle is on a trip. Complete or cancel the booking first.');
    }

    const [vehicle] = (await listVehicles(pool)).filter((v) => v.id === id);
    res.json(vehicle);
  });

  return router;
}
