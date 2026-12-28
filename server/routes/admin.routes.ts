import { Router } from 'express';
import { createPlaceSchema, idSchema, updateContactSchema, updatePlaceSchema } from '../../shared/validation.ts';
import { requireRole, type StaffLocals } from '../middleware/auth.ts';
import { getAnalytics } from '../services/analytics.service.ts';
import { resetDemoData } from '../services/demo.service.ts';
import { getHospital } from '../services/hospitals.service.ts';
import { addPlace, placeTables, updateContact, updatePlace } from '../services/settings.service.ts';

export function adminRoutes() {
  const router = Router();
  router.use(requireRole('admin'));

  const staff = (res: { locals: unknown }) => (res.locals as StaffLocals).staff;

  router.get('/analytics', async (_req, res) => {
    res.json({ data: await getAnalytics(staff(res).hospitalId) });
  });
  router.get('/settings', async (_req, res) => {
    res.json({ data: await getHospital(staff(res).hospitalId) });
  });
  router.patch('/settings/contact', async (req, res) => {
    res.json({ data: await updateContact(staff(res), updateContactSchema.parse(req.body)) });
  });
  for (const kind of ['rooms', 'waiting-areas'] as const) {
    router.post(`/settings/${kind}`, async (req, res) => {
      res.status(201).json({ data: await addPlace(staff(res), placeTables[kind], createPlaceSchema.parse(req.body)) });
    });
    router.patch(`/settings/${kind}/:id`, async (req, res) => {
      res.json({ data: await updatePlace(staff(res), placeTables[kind], idSchema.parse(req.params).id, updatePlaceSchema.parse(req.body)) });
    });
  }
  router.post('/demo-reset', async (_req, res) => {
    await resetDemoData(staff(res).hospitalId, staff(res).id);
    res.json({ data: { ok: true } });
  });
  return router;
}
