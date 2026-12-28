import { parseCookie, stringifySetCookie } from 'cookie';
import type { RequestHandler, Response } from 'express';
import type { UserRole } from '../../shared/constants.ts';
import type { StaffUser } from '../../shared/types.ts';
import { config } from '../config.ts';
import { findStaffSession } from '../services/auth.service.ts';
import { findPatientSession } from '../services/access.service.ts';
import { AppError } from '../utils/errors.ts';

export const STAFF_COOKIE = 'tawari_staff';
export const PATIENT_COOKIE = 'tawari_patient';

export type StaffLocals = { user: StaffUser };
export type PatientLocals = { visitId: number };

export function readCookie(header: string | undefined, name: string): string | undefined {
  return header ? parseCookie(header)[name] : undefined;
}

export function setSessionCookie(res: Response, name: string, value: string, expires: Date) {
  res.append(
    'Set-Cookie',
    stringifySetCookie({ name, value, httpOnly: true, sameSite: 'lax', secure: config.COOKIE_SECURE, path: '/', expires }),
  );
}

export const requireRole =
  (role: UserRole): RequestHandler<any, any, any, any, StaffLocals> =>
  async (req, res, next) => {
    const user = await findStaffSession(readCookie(req.headers.cookie, STAFF_COOKIE));
    if (!user) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in required');
    if (user.role !== role) throw new AppError(403, 'FORBIDDEN', 'Your role cannot do this');
    res.locals.user = user;
    next();
  };

/** The visit always comes from the session, never from anything the client sends. */
export const requirePatient: RequestHandler<any, any, any, any, PatientLocals> = async (req, res, next) => {
  const visitId = await findPatientSession(readCookie(req.headers.cookie, PATIENT_COOKIE));
  if (!visitId) throw new AppError(401, 'UNAUTHENTICATED', 'Scan your visit QR code to continue');
  res.locals.visitId = visitId;
  next();
};
