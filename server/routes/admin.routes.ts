import { Router } from 'express';
import { requireRole, type StaffLocals } from '../middleware/auth.ts';
import { getAnalytics } from '../services/analytics.service.ts';
import { resetDemoData } from '../services/demo.service.ts';

export function adminRoutes() {
  const router = Router();
  router.use(requireRole('admin'));

  const staff = (res: { locals: unknown }) => (res.locals as StaffLocals).staff;

  router.get('/analytics', async (_req, res) => {
    res.json({ data: await getAnalytics(staff(res).hospitalId) });
  });
  router.post('/demo-reset', async (_req, res) => {
    await resetDemoData(staff(res).hospitalId, staff(res).id);
    res.json({ data: { ok: true } });
  });
  return router;
}
