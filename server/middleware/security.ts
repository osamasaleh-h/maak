import type { ErrorRequestHandler, RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { ZodError } from 'zod';
import { CSRF_HEADER } from '../../shared/constants.ts';
import type { ApiFailure } from '../../shared/types.ts';
import { AppError } from '../utils/errors.ts';

/** Together with SameSite cookies: other sites cannot send this header, and their Origin will not match. */
export const csrfGuard: RequestHandler = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const { origin, host } = req.headers;
  const sameOrigin = !origin || (URL.canParse(origin) && new URL(origin).host === host);
  if (!req.headers[CSRF_HEADER] || !sameOrigin) throw new AppError(403, 'CSRF', 'Request origin not allowed');
  next();
};

export const limiter = (windowMinutes: number, limit: number, failuresOnly = false) =>
  rateLimit({
    windowMs: windowMinutes * 60_000,
    limit,
    skipSuccessfulRequests: failuresOnly,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests' } } satisfies ApiFailure);
    },
  });

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const send = (status: number, body: ApiFailure['error']) => res.status(status).json({ error: body } satisfies ApiFailure);
  if (error instanceof AppError) {
    if (error.retryAfterSeconds) res.set('Retry-After', String(error.retryAfterSeconds));
    return send(error.status, { code: error.code, message: error.message, retryAfterSeconds: error.retryAfterSeconds });
  }
  if (error instanceof ZodError) {
    return send(400, { code: 'VALIDATION', message: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
  }
  if (typeof error?.status === 'number' && error.status >= 400 && error.status < 500) {
    return send(error.status, { code: 'VALIDATION', message: 'Malformed request' });
  }
  // Request bodies and page URLs are never logged: they can contain access tokens.
  console.error(`${req.method} ${req.path} failed:`, error?.cause?.message ?? error?.message);
  return send(500, { code: 'INTERNAL', message: 'Something went wrong' });
};
