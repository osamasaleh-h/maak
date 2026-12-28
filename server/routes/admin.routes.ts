import { Router } from 'express';
import { requireRole, type StaffLocals } from '../middleware/auth.ts';
import { getAnalytics } from '../services/analytics.service.ts';
import { resetDemoData } from '../services/demo.service.ts';

export function adminRoutes() {
  const router = Router();
  router.use(requireRole('admin'));

  router.get('/analytics', async (_req, res) => {
    res.json({ data: await getAnalytics() });
  });
  router.post('/demo-reset', async (_req, res) => {
    await resetDemoData((res.locals as StaffLocals).user.id);
    res.json({ data: { ok: true } });
  });
  return router;
}
