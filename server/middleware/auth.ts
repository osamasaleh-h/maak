import { parseCookie, stringifySetCookie } from 'cookie';
import type { RequestHandler, Response } from 'express';
import type { UserRole } from '../../shared/constants.ts';
import { config } from '../config.ts';
import { findStaffSession } from '../services/auth.service.ts';
import { findPatientSession } from '../services/access.service.ts';
import type { Staff } from '../services/hospitals.service.ts';
import { AppError } from '../utils/errors.ts';

export const STAFF_COOKIE = 'tawari_staff';
export const PATIENT_COOKIE = 'tawari_patient';

export type StaffLocals = { staff: Staff };
export type SuperAdminLocals = { superAdminId: number };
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

/** The hospital always comes from the signed-in account, never from anything the client sends. */
export const requireRole =
  (role: Exclude<UserRole, 'super_admin'>): RequestHandler<any, any, any, any, StaffLocals> =>
  async (req, res, next) => {
    const session = await findStaffSession(readCookie(req.headers.cookie, STAFF_COOKIE));
    if (!session) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in required');
    if (session.user.role !== role || session.hospitalId === null) throw new AppError(403, 'FORBIDDEN', 'Your role cannot do this');
    res.locals.staff = { id: session.user.id, hospitalId: session.hospitalId };
    next();
  };

/** Super administrators belong to no hospital, so they never pass requireRole and cannot reach a visit. */
export const requireSuperAdmin: RequestHandler<any, any, any, any, SuperAdminLocals> = async (req, res, next) => {
  const session = await findStaffSession(readCookie(req.headers.cookie, STAFF_COOKIE));
  if (!session) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in required');
  if (session.user.role !== 'super_admin') throw new AppError(403, 'FORBIDDEN', 'Your role cannot do this');
  res.locals.superAdminId = session.user.id;
  next();
};

/** The visit always comes from the session, never from anything the client sends. */
export const requirePatient: RequestHandler<any, any, any, any, PatientLocals> = async (req, res, next) => {
  const visitId = await findPatientSession(readCookie(req.headers.cookie, PATIENT_COOKIE));
  if (!visitId) throw new AppError(401, 'UNAUTHENTICATED', 'Scan your visit QR code to continue');
  res.locals.visitId = visitId;
  next();
};
