import { Router } from 'express';
import { feedbackSchema, idSchema, patientAccessSchema, readNotificationsSchema, submitAlertSchema } from '../../shared/validation.ts';
import { PATIENT_COOKIE, requirePatient, setSessionCookie, type PatientLocals } from '../middleware/auth.ts';
import { limiter } from '../middleware/security.ts';
import { exchangeToken } from '../services/access.service.ts';
import { listVisitReports, submitReport } from '../services/alerts.service.ts';
import { submitFeedback } from '../services/feedback.service.ts';
import { getHospitalOfVisit } from '../services/hospitals.service.ts';
import { listNotifications, markListRead, markRead } from '../services/notifications.service.ts';
import { getJourney, getPatientVisit } from '../services/visits.service.ts';
import { AppError } from '../utils/errors.ts';

export function patientRoutes() {
  const router = Router();

  router.post('/access', limiter(15, 60, true), async (req, res) => {
    const parsed = patientAccessSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(401, 'TOKEN_INVALID', 'This QR code is not valid');
    const { session, expiry } = await exchangeToken(parsed.data.token);
    setSessionCookie(res, PATIENT_COOKIE, session, expiry);
    res.json({ data: { ok: true } });
  });

  router.use(requirePatient);
  const visitId = (res: { locals: unknown }) => (res.locals as PatientLocals).visitId;

  router.get('/visit', async (_req, res) => {
    res.json({ data: await getPatientVisit(visitId(res)) });
  });
  router.get('/hospital', async (_req, res) => {
    res.json({ data: await getHospitalOfVisit(visitId(res)) });
  });
  router.get('/journey', async (_req, res) => {
    res.json({ data: await getJourney(visitId(res)) });
  });
  router.get('/alerts', async (_req, res) => {
    res.json({ data: await listVisitReports(visitId(res)) });
  });
  router.post('/alerts', async (req, res) => {
    const { alert, created } = await submitReport(visitId(res), submitAlertSchema.parse(req.body).clientRequestId);
    res.status(created ? 201 : 200).json({ data: alert });
  });
  router.get('/notifications', async (_req, res) => {
    res.json({ data: await listNotifications(visitId(res)) });
  });
  router.patch('/notifications/read', async (req, res) => {
    await markListRead(visitId(res), readNotificationsSchema.parse(req.body).upToId);
    res.json({ data: { ok: true } });
  });
  router.patch('/notifications/:id/read', async (req, res) => {
    await markRead(visitId(res), idSchema.parse(req.params).id);
    res.json({ data: { ok: true } });
  });
  router.post('/feedback', async (req, res) => {
    await submitFeedback(visitId(res), feedbackSchema.parse(req.body));
    res.status(201).json({ data: { ok: true } });
  });
  return router;
}
