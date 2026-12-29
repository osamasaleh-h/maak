import { sql } from 'drizzle-orm';
import request from 'supertest';
import { CSRF_HEADER, type UserRole } from '../shared/constants.ts';
import { DEFAULT_CONTACT, type FloorPlanId } from '../shared/floor-plans.ts';
import { users } from '../shared/schema.ts';
import type { VisitAccess } from '../shared/types.ts';
import { createApp } from '../server/app.ts';
import { db } from '../server/database/db.ts';
import { insertHospital } from '../server/services/hospitals.service.ts';
import { hashPassword } from '../server/utils/crypto.ts';

export const PASSWORD = 'test-only-password';
const passwordHash = hashPassword(PASSWORD);

/** Fictional. Searched for in every answer that must not contain it. */
export const REASON = 'سبب خيالي للاختبار';

/** A browser-like client that keeps cookies and sends the CSRF header. */
export const client = (app = createApp()) => request.agent(app).set(CSRF_HEADER, '1');
export type Client = ReturnType<typeof client>;

/** Ids after a reset. Al Hayat rooms 1 to 3 have those ids too. */
export const HAYAT = { id: 1, areaA: 1, areaB: 2, rooms: [1, 2, 3] };
export const NOOR = { id: 2, area: 3, rooms: [4, 5, 6] };

/** Two hospitals, each with a nurse and an administrator, and one super administrator. */
export async function resetDatabase() {
  await db.execute(sql`truncate hospitals, audit_logs restart identity cascade`);
  const hash = await passwordHash;
  await db.transaction(async (tx) => {
    const add = (code: FloorPlanId, nameAr: string, nameEn: string) =>
      insertHospital(tx, { code, nameAr, nameEn, floorPlan: code, status: 'active', contactAr: DEFAULT_CONTACT.ar, contactEn: DEFAULT_CONTACT.en });
    const hayat = await add('hayat', 'مستشفى الحياة التجريبي', 'Al Hayat Demo Hospital');
    const noor = await add('noor', 'مستشفى النور التجريبي', 'Al Noor Demo Hospital');
    const staff: [string, UserRole, number | null][] = [['nurse', 'nurse', hayat], ['admin', 'admin', hayat], ['noor-nurse', 'nurse', noor], ['noor-admin', 'admin', noor], ['super', 'super_admin', null]];
    await tx.insert(users).values(staff.map(([username, role, hospitalId]) => ({ username, passwordHash: hash, role, hospitalId })));
  });
}

export async function signIn(username: 'nurse' | 'admin' | 'noor-nurse' | 'noor-admin' | 'super'): Promise<Client> {
  const agent = client();
  await agent.post('/api/auth/login').send({ username, password: PASSWORD }).expect(200);
  return agent;
}

export async function newVisit(nurse: Client, body: object = {}): Promise<VisitAccess & { token: string }> {
  const res = await nurse.post('/api/nurse/visits').send({ reason: REASON, ...body }).expect(201);
  return { ...res.body.data, token: res.body.data.patientUrl.split('/').pop() };
}

export async function openPortal(token: string): Promise<Client> {
  const patient = client();
  await patient.post('/api/patient/access').send({ token }).expect(200);
  return patient;
}

/** Moves existing reports into the past so the repeat-tap window has passed. */
export const ageReports = () => db.execute(sql`update alerts set submitted_at = submitted_at - interval '5 minutes'`);
