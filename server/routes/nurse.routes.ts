import { Router } from 'express';
import * as v from '../../shared/validation.ts';
import { requireRole, type StaffLocals } from '../middleware/auth.ts';
import * as access from '../services/access.service.ts';
import * as alerts from '../services/alerts.service.ts';
import { visitHistory } from '../services/audit.service.ts';
import * as visits from '../services/visits.service.ts';

export function nurseRoutes() {
  const router = Router();
  router.use(requireRole('nurse'));
  const userId = (res: { locals: unknown }) => (res.locals as StaffLocals).user.id;
  const id = (req: { params: unknown }) => v.idSchema.parse(req.params).id;

  router.get('/visits', async (req, res) => {
    res.json({ data: await visits.listVisits(v.listVisitsSchema.parse(req.query)) });
  });
  router.post('/visits', async (req, res) => {
    res.status(201).json({ data: await visits.createVisit(v.createVisitSchema.parse(req.body), userId(res)) });
  });
  router.get('/visits/:id', async (req, res) => {
    res.json({ data: await visits.getStaffVisit(id(req)) });
  });
  router.get('/visits/:id/history', async (req, res) => {
    res.json({ data: await visitHistory(id(req)) });
  });
  router.patch('/visits/:id/status', async (req, res) => {
    res.json({ data: await visits.updateStatus(id(req), v.updateStatusSchema.parse(req.body).status, userId(res)) });
  });
  router.patch('/visits/:id/priority', async (req, res) => {
    res.json({ data: await visits.updatePriority(id(req), v.updatePrioritySchema.parse(req.body).priority, userId(res)) });
  });
  router.patch('/visits/:id/location', async (req, res) => {
    res.json({ data: await visits.updateLocation(id(req), v.updateLocationSchema.parse(req.body), userId(res)) });
  });
  router.post('/visits/:id/call', async (req, res) => {
    res.json({ data: await visits.callPatient(id(req), v.callSchema.parse(req.body).room, userId(res)) });
  });
  router.post('/visits/:id/no-response', async (req, res) => {
    res.json({ data: await visits.recordNoResponse(id(req), userId(res)) });
  });
  router.post('/visits/:id/complete', async (req, res) => {
    res.json({ data: await visits.completeVisit(id(req), userId(res)) });
  });
  router.post('/visits/:id/regenerate-token', async (req, res) => {
    res.json({ data: await access.regenerateToken(id(req), userId(res)) });
  });
  router.post('/visits/:id/revoke-token', async (req, res) => {
    await access.revokeToken(id(req), userId(res));
    res.json({ data: await visits.getStaffVisit(id(req)) });
  });

  router.get('/alerts', async (_req, res) => {
    res.json({ data: await alerts.listStaffAlerts() });
  });
  for (const step of ['acknowledge', 'review', 'resolve'] as const) {
    router.patch(`/alerts/:id/${step}`, async (req, res) => {
      res.json({ data: await alerts.advanceReport(id(req), step, userId(res)) });
    });
  }
  return router;
}
