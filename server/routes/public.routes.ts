import { Router } from 'express';
import { DEFAULT_HOSPITAL_CODE } from '../../shared/constants.ts';
import { hospitalCodeSchema } from '../../shared/validation.ts';
import { listPublicCalls } from '../services/calls.service.ts';
import { notFound } from '../utils/errors.ts';

export function publicRoutes() {
  const router = Router();
  router.get('/calls', async (_req, res) => {
    res.json({ data: await listPublicCalls(DEFAULT_HOSPITAL_CODE) });
  });
  router.get('/calls/:code', async (req, res) => {
    const parsed = hospitalCodeSchema.safeParse(req.params);
    if (!parsed.success) throw notFound('Hospital');
    res.json({ data: await listPublicCalls(parsed.data.code) });
  });
  return router;
}
