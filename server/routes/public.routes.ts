import { Router } from 'express';
import { listPublicCalls } from '../services/calls.service.ts';

export function publicRoutes() {
  const router = Router();
  router.get('/calls', async (_req, res) => {
    res.json({ data: await listPublicCalls() });
  });
  return router;
}
