import { eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { auditLogs, hospitals, users } from '../shared/schema.ts';
import type { HospitalSummary } from '../shared/types.ts';
import { db } from '../server/database/db.ts';
import { client, HAYAT, newVisit, NOOR, openPortal, REASON, resetDatabase, signIn, type Client } from './helpers.ts';

let boss: Client;
let nurse: Client;
beforeEach(async () => {
  await resetDatabase();
  [boss, nurse] = await Promise.all([signIn('super'), signIn('nurse')]);
});
const AMAL = {
  nameAr: 'مستشفى الأمل التجريبي', nameEn: 'Al Amal Demo Hospital', code: 'amal', floorPlan: 'noor',
  admin: { username: 'amal-admin', password: 'test-only-admin-1' }, nurse: { username: 'amal-nurse', password: 'test-only-nurse-1' },
};
const register = (body: object = AMAL) => boss.post('/api/super-admin/hospitals').send(body);
const status = (id: number, value: unknown) => boss.patch(`/api/super-admin/hospitals/${id}/status`).send({ status: value });
const login = async (account: { username: string; password: string }) => {
  const agent = client();
  await agent.post('/api/auth/login').send(account).expect(200);
  return agent;
};
const totals = async () => (await db.execute(sql`select (select count(*)::int from hospitals) h, (select count(*)::int from rooms) r, (select count(*)::int from waiting_areas) w, (select count(*)::int from users) u`)).rows[0];

describe('hospital list', () => {
  it('shows status and counts, and nothing about a visit', async () => {
    await newVisit(nurse);
    const { visit } = await newVisit(nurse);
    await nurse.post(`/api/nurse/visits/${visit.id}/complete`).expect(200);
    const list: HospitalSummary[] = (await boss.get('/api/super-admin/hospitals').expect(200)).body.data;
    expect(list.map((h) => h.code)).toEqual(['hayat', 'noor']);
    expect(list[0]!.totals).toMatchObject({ visits: 2, openVisits: 1, rooms: 3 });
    expect(list[1]!.totals).toMatchObject({ visits: 0, openVisits: 0, rooms: 3 });
    expect(Object.keys(list[0]!).sort()).toEqual(['code', 'createdAt', 'id', 'name', 'status', 'totals']);
    expect(JSON.stringify(list)).not.toContain('ER-');
  });
});

describe('registration', () => {
  it('creates a hospital that works immediately and is separate from the others', async () => {
    const list: HospitalSummary[] = (await register().expect(201)).body.data;
    expect(list.at(-1)).toMatchObject({ code: 'amal', name: { ar: AMAL.nameAr, en: AMAL.nameEn }, status: 'trial', totals: { visits: 0, openVisits: 0, staff: 2, rooms: 3 } });
    const [newNurse, newAdmin] = await Promise.all([login(AMAL.nurse), login(AMAL.admin)]);
    const info = (await newNurse.get('/api/nurse/hospital').expect(200)).body.data;
    expect(info.name.en).toBe(AMAL.nameEn);
    const { visit, token } = await newVisit(newNurse);
    expect(visit.publicVisitNumber).toBe('ER-101');
    await newNurse.post(`/api/nurse/visits/${visit.id}/call`).send({ room: info.rooms[0].id }).expect(200);
    const patient = await openPortal(token);
    expect((await patient.get('/api/patient/hospital').expect(200)).body.data.name.ar).toBe(AMAL.nameAr);
    expect((await client().get('/api/public/calls/amal').expect(200)).body.data.current.publicVisitNumber).toBe('ER-101');
    expect((await client().get('/api/public/calls/hayat').expect(200)).body.data.current).toBeNull();
    await newAdmin.get('/api/admin/settings').expect(200);
    await nurse.get(`/api/nurse/visits/${visit.id}`).expect(404);
    await newNurse.post(`/api/nurse/visits/${visit.id}/call`).send({ room: HAYAT.rooms[0] }).expect(404);
  });

  it('creates nothing at all when a code or username is taken', async () => {
    const before = await totals();
    const [existing] = await db.select().from(users).where(eq(users.hospitalId, NOOR.id)).limit(1);
    expect((await register({ ...AMAL, code: 'noor' }).expect(409)).body.error.code).toBe('CODE_TAKEN');
    for (const role of ['admin', 'nurse'] as const) {
      expect((await register({ ...AMAL, [role]: { ...AMAL[role], username: existing!.username } }).expect(409)).body.error.code).toBe('USERNAME_TAKEN');
    }
    expect(await totals()).toEqual(before);
    const both = await Promise.all([register(), register()]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('refuses unusable input', async () => {
    const before = await totals();
    const bad = [
      {}, { ...AMAL, nameAr: '' }, { ...AMAL, nameEn: '<b>x</b>' }, { ...AMAL, code: 'Al Amal' }, { ...AMAL, code: 'a' }, { ...AMAL, floorPlan: 'other' },
      { ...AMAL, admin: { username: 'amal-admin', password: 'short' } }, { ...AMAL, nurse: { username: 'A B', password: AMAL.nurse.password } },
      { ...AMAL, nurse: { ...AMAL.nurse, username: AMAL.admin.username } }, { ...AMAL, nurse: undefined },
    ];
    for (const body of bad) await register(body).expect(400);
    expect(await totals()).toEqual(before);
  });

  it('never returns or records a password', async () => {
    const reply = await register().expect(201);
    const logs = await db.select().from(auditLogs).where(eq(auditLogs.action, 'hospital.registered'));
    expect(logs).toHaveLength(1);
    const rows = await db.select().from(users).where(eq(users.username, AMAL.admin.username));
    for (const text of [JSON.stringify(reply.body), JSON.stringify(logs), JSON.stringify(rows)]) {
      expect(text).not.toContain(AMAL.admin.password);
      expect(text).not.toContain(AMAL.nurse.password);
    }
  });
});

describe('status', () => {
  it('stops only new visits when a hospital becomes inactive', async () => {
    const { visit, token } = await newVisit(nurse);
    const patient = await openPortal(token);
    expect((await status(HAYAT.id, 'inactive').expect(200)).body.data[0].status).toBe('inactive');
    const refused = await nurse.post('/api/nurse/visits').send({ reason: REASON }).expect(409);
    expect(refused.body.error.code).toBe('HOSPITAL_INACTIVE');
    // Everything already open continues.
    await patient.get('/api/patient/visit').expect(200);
    await nurse.post(`/api/nurse/visits/${visit.id}/call`).send({ room: HAYAT.rooms[0] }).expect(200);
    expect((await client().get('/api/public/calls/hayat').expect(200)).body.data.current).not.toBeNull();
    await signIn('nurse');
    await nurse.post(`/api/nurse/visits/${visit.id}/complete`).expect(200);
    // The other hospital is not affected.
    await newVisit(await signIn('noor-nurse'));
    await status(HAYAT.id, 'active').expect(200);
    await newVisit(nurse);
  });

  it('refuses an unknown status or hospital', async () => {
    for (const value of [undefined, 'closed', 1]) await status(HAYAT.id, value).expect(400);
    await status(9999, 'active').expect(404);
    expect((await db.select({ id: hospitals.id }).from(hospitals).where(eq(hospitals.status, 'inactive')))).toHaveLength(0);
  });
});

describe('access', () => {
  it('is only for super administrators', async () => {
    const patient = await openPortal((await newVisit(nurse)).token);
    for (const [who, code] of [[client(), 401], [patient, 401], [nurse, 403], [await signIn('admin'), 403]] as const) {
      await who.get('/api/super-admin/hospitals').expect(code);
      await who.post('/api/super-admin/hospitals').send(AMAL).expect(code);
      await who.patch(`/api/super-admin/hospitals/${HAYAT.id}/status`).send({ status: 'inactive' }).expect(code);
    }
  });

  it('gives super administrators no way to a visit, report or hospital administration', async () => {
    const { visit } = await newVisit(nurse);
    for (const path of ['/nurse/visits', `/nurse/visits/${visit.id}`, `/nurse/visits/${visit.id}/history`, '/nurse/alerts', '/nurse/hospital', '/admin/analytics', '/admin/settings']) await boss.get(`/api${path}`).expect(403);
    await boss.get('/api/patient/visit').expect(401);
  });
});
