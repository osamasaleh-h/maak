import { Router } from 'express';
import { hospitalStatusSchema, idSchema, registerHospitalSchema } from '../../shared/validation.ts';
import { requireSuperAdmin, type SuperAdminLocals } from '../middleware/auth.ts';
import { listHospitals, registerHospital, setHospitalStatus } from '../services/super-admin.service.ts';

export function superAdminRoutes() {
  const router = Router();
  router.use(requireSuperAdmin);
  const userId = (res: { locals: unknown }) => (res.locals as SuperAdminLocals).superAdminId;

  router.get('/hospitals', async (_req, res) => {
    res.json({ data: await listHospitals() });
  });
  router.post('/hospitals', async (req, res) => {
    res.status(201).json({ data: await registerHospital(registerHospitalSchema.parse(req.body), userId(res)) });
  });
  router.patch('/hospitals/:id/status', async (req, res) => {
    res.json({ data: await setHospitalStatus(idSchema.parse(req.params).id, hospitalStatusSchema.parse(req.body).status, userId(res)) });
  });
  return router;
}
