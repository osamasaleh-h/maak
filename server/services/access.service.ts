import { and, eq, gt } from 'drizzle-orm';
import QRCode from 'qrcode';
import { PATIENT_TOKEN_HOURS } from '../../shared/constants.ts';
import { patientSessions, visits } from '../../shared/schema.ts';
import type { VisitAccess } from '../../shared/types.ts';
import { appBaseUrl } from '../config.ts';
import { db } from '../database/db.ts';
import { randomToken, sha256 } from '../utils/crypto.ts';
import { AppError } from '../utils/errors.ts';
import { audit } from './audit.service.ts';
import type { Staff } from './hospitals.service.ts';
import { getStaffVisit, lockStaffVisit } from './visits.service.ts';

export function newAccessToken() {
  const token = randomToken();
  return { token, accessTokenHash: sha256(token), tokenExpiry: new Date(Date.now() + PATIENT_TOKEN_HOURS * 3_600_000) };
}

/** The raw token leaves the server only here, once. Only its hash is stored. */
export async function describeAccess(hospitalId: number, visitId: number, token: string, expiry: Date): Promise<VisitAccess> {
  const patientUrl = `${appBaseUrl()}/patient/${token}`;
  return {
    visit: await getStaffVisit(hospitalId, visitId),
    patientUrl,
    qrDataUrl: await QRCode.toDataURL(patientUrl, { width: 640, margin: 2, errorCorrectionLevel: 'M' }),
    expiresAt: expiry.toISOString(),
  };
}

/** Replaces the QR code and signs out every device that used the old one. */
export async function regenerateToken(staff: Staff, visitId: number): Promise<VisitAccess> {
  const { token, ...columns } = newAccessToken();
  await db.transaction(async (tx) => {
    await lockStaffVisit(tx, staff, visitId);
    await tx.update(visits).set(columns).where(eq(visits.id, visitId));
    await tx.delete(patientSessions).where(eq(patientSessions.visitId, visitId));
    await audit(tx, { userId: staff.id, visitId, action: 'access.regenerated', entityType: 'visit', entityId: visitId });
  });
  return describeAccess(staff.hospitalId, visitId, token, columns.tokenExpiry);
}

export async function revokeToken(staff: Staff, visitId: number) {
  await db.transaction(async (tx) => {
    await lockStaffVisit(tx, staff, visitId);
    await tx.update(visits).set({ accessTokenHash: null }).where(eq(visits.id, visitId));
    await tx.delete(patientSessions).where(eq(patientSessions.visitId, visitId));
    await audit(tx, { userId: staff.id, visitId, action: 'access.revoked', entityType: 'visit', entityId: visitId });
  });
}

export async function exchangeToken(token: string) {
  return db.transaction(async (tx) => {
    // Locked so a simultaneous revoke cannot leave a live session behind.
    const [visit] = await tx
      .select({ id: visits.id, expiry: visits.tokenExpiry })
      .from(visits)
      .where(eq(visits.accessTokenHash, sha256(token)))
      .for('update');
    if (!visit) throw new AppError(401, 'TOKEN_INVALID', 'This QR code is not valid');
    if (visit.expiry <= new Date()) throw new AppError(410, 'TOKEN_EXPIRED', 'This QR code has expired');
    const session = randomToken();
    await tx.insert(patientSessions).values({ id: sha256(session), visitId: visit.id, expiry: visit.expiry });
    return { session, expiry: visit.expiry };
  });
}

export async function findPatientSession(session: string | undefined): Promise<number | null> {
  if (!session) return null;
  const [row] = await db
    .select({ visitId: patientSessions.visitId })
    .from(patientSessions)
    .where(and(eq(patientSessions.id, sha256(session)), gt(patientSessions.expiry, new Date())));
  return row?.visitId ?? null;
}
