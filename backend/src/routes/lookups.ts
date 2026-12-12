import { Router } from 'express';
import type { Queryable } from '../db/pool';
import { listHospitals, listLocations } from '../repositories/lookupRepo';

/** Public reference data for the signup and booking forms. */
export function lookupsRouter(db: Queryable): Router {
  const router = Router();

  router.get('/locations', async (_req, res) => {
    res.json({ data: await listLocations(db) });
  });

  router.get('/hospitals', async (_req, res) => {
    res.json({ data: await listHospitals(db) });
  });

  return router;
}
