import { Router } from 'express';
import * as v from '../../shared/validation.ts';
import { requireRole, type StaffLocals } from '../middleware/auth.ts';
import * as access from '../services/access.service.ts';
import * as alerts from '../services/alerts.service.ts';
import { visitHistory } from '../services/audit.service.ts';
import { getHospital } from '../services/hospitals.service.ts';
import * as visits from '../services/visits.service.ts';

export function nurseRoutes() {
  const router = Router();
  router.use(requireRole('nurse'));
  const staff = (res: { locals: unknown }) => (res.locals as StaffLocals).staff;
  const id = (req: { params: unknown }) => v.idSchema.parse(req.params).id;

  router.get('/hospital', async (_req, res) => {
    res.json({ data: await getHospital(staff(res).hospitalId) });
  });
  router.get('/visits', async (req, res) => {
    res.json({ data: await visits.listVisits(staff(res).hospitalId, v.listVisitsSchema.parse(req.query)) });
  });
  router.post('/visits', async (req, res) => {
    res.status(201).json({ data: await visits.createVisit(v.createVisitSchema.parse(req.body), staff(res)) });
  });
  router.get('/visits/:id', async (req, res) => {
    res.json({ data: await visits.getStaffVisit(staff(res).hospitalId, id(req)) });
  });
  router.get('/visits/:id/history', async (req, res) => {
    res.json({ data: await visitHistory(staff(res).hospitalId, id(req)) });
  });
  router.patch('/visits/:id/status', async (req, res) => {
    res.json({ data: await visits.updateStatus(staff(res), id(req), v.updateStatusSchema.parse(req.body).status) });
  });
  router.patch('/visits/:id/priority', async (req, res) => {
    res.json({ data: await visits.updatePriority(staff(res), id(req), v.updatePrioritySchema.parse(req.body).priority) });
  });
  router.patch('/visits/:id/reason', async (req, res) => {
    res.json({ data: await visits.updateReason(staff(res), id(req), v.updateReasonSchema.parse(req.body).reason) });
  });
  router.patch('/visits/:id/report-button', async (req, res) => {
    res.json({ data: await visits.updateReportButton(staff(res), id(req), v.updateReportButtonSchema.parse(req.body).enabled) });
  });
  router.patch('/visits/:id/location', async (req, res) => {
    res.json({ data: await visits.updateLocation(staff(res), id(req), v.updateLocationSchema.parse(req.body)) });
  });
  router.post('/visits/:id/call', async (req, res) => {
    res.json({ data: await visits.callPatient(staff(res), id(req), v.callSchema.parse(req.body).room) });
  });
  router.post('/visits/:id/no-response', async (req, res) => {
    res.json({ data: await visits.recordNoResponse(staff(res), id(req)) });
  });
  router.post('/visits/:id/complete', async (req, res) => {
    res.json({ data: await visits.completeVisit(staff(res), id(req)) });
  });
  router.post('/visits/:id/regenerate-token', async (req, res) => {
    res.json({ data: await access.regenerateToken(staff(res), id(req)) });
  });
  router.post('/visits/:id/revoke-token', async (req, res) => {
    await access.revokeToken(staff(res), id(req));
    res.json({ data: await visits.getStaffVisit(staff(res).hospitalId, id(req)) });
  });

  router.get('/alerts', async (_req, res) => {
    res.json({ data: await alerts.listStaffAlerts(staff(res).hospitalId) });
  });
  for (const step of ['acknowledge', 'review', 'resolve'] as const) {
    router.patch(`/alerts/:id/${step}`, async (req, res) => {
      res.json({ data: await alerts.advanceReport(staff(res), id(req), step) });
    });
  }
  return router;
}
