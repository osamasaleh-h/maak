import { Router } from 'express';
import { loginSchema } from '../../shared/validation.ts';
import { readCookie, setSessionCookie, STAFF_COOKIE } from '../middleware/auth.ts';
import { limiter } from '../middleware/security.ts';
import * as auth from '../services/auth.service.ts';
import { AppError } from '../utils/errors.ts';

export function authRoutes() {
  const router = Router();

  router.post('/login', limiter(15, 10, true), async (req, res) => {
    const { username, password } = loginSchema.parse(req.body);
    const { token, expiry, user } = await auth.login(username, password);
    setSessionCookie(res, STAFF_COOKIE, token, expiry);
    res.json({ data: user });
  });

  router.post('/logout', async (req, res) => {
    await auth.logout(readCookie(req.headers.cookie, STAFF_COOKIE));
    setSessionCookie(res, STAFF_COOKIE, '', new Date(0));
    res.json({ data: { ok: true } });
  });

  router.get('/me', async (req, res) => {
    const session = await auth.findStaffSession(readCookie(req.headers.cookie, STAFF_COOKIE));
    if (!session) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in required');
    res.json({ data: session.user });
  });

  return router;
}
