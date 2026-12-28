import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { sql } from 'drizzle-orm';
import express from 'express';
import helmet from 'helmet';
import { db } from './database/db.ts';
import { csrfGuard, errorHandler, limiter } from './middleware/security.ts';
import { adminRoutes } from './routes/admin.routes.ts';
import { authRoutes } from './routes/auth.routes.ts';
import { nurseRoutes } from './routes/nurse.routes.ts';
import { patientRoutes } from './routes/patient.routes.ts';
import { publicRoutes } from './routes/public.routes.ts';
import { superAdminRoutes } from './routes/super-admin.routes.ts';
import { notFound } from './utils/errors.ts';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    helmet({
      // The demo runs over plain HTTP on the local network, so nothing may force HTTPS.
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
      strictTransportSecurity: false,
      crossOriginOpenerPolicy: false,
      originAgentCluster: false,
    }),
  );

  const api = express.Router();
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(limiter(1, 1200), csrfGuard, express.json({ limit: '10kb' }));
  api.get('/health', async (_req, res) => {
    await db.execute(sql`select 1`);
    res.json({ data: { ok: true } });
  });
  api.use('/auth', authRoutes());
  api.use('/nurse', nurseRoutes());
  api.use('/patient', patientRoutes());
  api.use('/admin', adminRoutes());
  api.use('/super-admin', superAdminRoutes());
  api.use('/public', publicRoutes());
  api.use(() => {
    throw notFound('Endpoint');
  });
  app.use('/api', api);

  const clientDir = resolve('dist/client');
  if (existsSync(clientDir)) {
    app.use(express.static(clientDir));
    app.get('/{*path}', (req, res, next) => {
      // A missing file (such as an optional recording) is a real 404, not the app page.
      if (/\.\w+$/.test(req.path)) return next(notFound('File'));
      res.sendFile('index.html', { root: clientDir });
    });
  }
  app.use(errorHandler);
  return app;
}
