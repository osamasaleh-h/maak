import { sql } from 'drizzle-orm';
import request from 'supertest';
import { CSRF_HEADER, type UserRole } from '../shared/constants.ts';
import { users } from '../shared/schema.ts';
import type { VisitAccess } from '../shared/types.ts';
import { createApp } from '../server/app.ts';
import { db } from '../server/database/db.ts';
import { hashPassword } from '../server/utils/crypto.ts';

export const PASSWORD = 'test-only-password';
const passwordHash = hashPassword(PASSWORD);

/** A browser-like client that keeps cookies and sends the CSRF header. */
export const client = (app = createApp()) => request.agent(app).set(CSRF_HEADER, '1');
export type Client = ReturnType<typeof client>;

export async function resetDatabase() {
  await db.execute(sql`truncate users, visits, audit_logs restart identity cascade`);
  await db.execute(sql`alter sequence visit_number_seq restart with 101`);
  const hash = await passwordHash;
  await db.insert(users).values((['nurse', 'admin'] as UserRole[]).map((role) => ({ username: role, passwordHash: hash, role })));
}

export async function signIn(role: UserRole): Promise<Client> {
  const agent = client();
  await agent.post('/api/auth/login').send({ username: role, password: PASSWORD }).expect(200);
  return agent;
}

export async function newVisit(nurse: Client, body: object = {}): Promise<VisitAccess & { token: string }> {
  const res = await nurse.post('/api/nurse/visits').send(body).expect(201);
  return { ...res.body.data, token: res.body.data.patientUrl.split('/').pop() };
}

export async function openPortal(token: string): Promise<Client> {
  const patient = client();
  await patient.post('/api/patient/access').send({ token }).expect(200);
  return patient;
}

/** Moves existing reports into the past so the repeat-tap window has passed. */
export const ageReports = () => db.execute(sql`update alerts set submitted_at = submitted_at - interval '5 minutes'`);
