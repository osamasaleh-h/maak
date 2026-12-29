import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { auditLogs, visits } from '../shared/schema.ts';
import type { StaffAlert, StaffVisit } from '../shared/types.ts';
import { db } from '../server/database/db.ts';
import { resetDemoData } from '../server/services/demo.service.ts';
import { client, HAYAT, newVisit, NOOR, openPortal, REASON, resetDatabase, signIn, type Client } from './helpers.ts';

let nurse: Client;
beforeEach(async () => {
  await resetDatabase();
  nurse = await signIn('nurse');
});
afterEach(() => vi.restoreAllMocks());

const EDITED = 'سبب معدّل للاختبار';
const create = (reason: unknown) => nurse.post('/api/nurse/visits').send({ reason });
const edit = (id: number, reason: unknown, who = nurse) => who.patch(`/api/nurse/visits/${id}/reason`).send({ reason });
const unusable = [undefined, null, 5, '', '   ', 'ab', ' ab ', 'x'.repeat(121), 'one\u0000two'];

describe('recording the reason', () => {
  it('is required and between 3 and 120 characters after trimming', async () => {
    for (const reason of unusable) expect((await create(reason).expect(400)).body.error.code).toBe('VALIDATION');
    expect(await db.select().from(visits)).toHaveLength(0);
    for (const [sent, stored] of [['abc', 'abc'], ['  ألم   في البطن ', 'ألم في البطن'], [` ${'x'.repeat(120)} `, 'x'.repeat(120)], ['a <b> {c}', 'a <b> {c}']]) {
      expect((await create(sent).expect(201)).body.data.visit.reason).toBe(stored);
    }
  });

  it('reaches the nurse in the list, details and report', async () => {
    const { visit, token } = await newVisit(nurse);
    await (await openPortal(token)).post('/api/patient/alerts').send({ clientRequestId: crypto.randomUUID() }).expect(201);
    expect((await nurse.get('/api/nurse/visits')).body.data.visits[0].reason).toBe(REASON);
    expect((await nurse.get(`/api/nurse/visits/${visit.id}`)).body.data.reason).toBe(REASON);
    expect((await nurse.get('/api/nurse/alerts')).body.data[0].reason).toBe(REASON);
  });

  it('is null for a visit from before it existed, and can be added then', async () => {
    const { visit } = await newVisit(nurse);
    await db.update(visits).set({ visitReason: null });
    expect((await nurse.get(`/api/nurse/visits/${visit.id}`).expect(200)).body.data.reason).toBeNull();
    expect((await edit(visit.id, EDITED).expect(200)).body.data.reason).toBe(EDITED);
  });
});

describe('editing the reason', () => {
  it('changes nothing else, and logs only that it changed', async () => {
    const { visit } = await newVisit(nurse, { priority: 4 });
    const after: StaffVisit = (await edit(visit.id, ` ${EDITED} `).expect(200)).body.data;
    // Priority, stage and the update time patients see all stay the same.
    expect(after).toEqual({ ...visit, reason: EDITED });
    await edit(visit.id, EDITED).expect(200);
    const logs = await db.select().from(auditLogs).where(eq(auditLogs.action, 'visit.reason'));
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ visitId: visit.id, details: null });
    expect((await nurse.get(`/api/nurse/visits/${visit.id}/history`)).body.data[0]).toMatchObject({ action: 'visit.reason', details: null });
  });

  it('refuses unusable text and completed visits', async () => {
    const { visit } = await newVisit(nurse);
    for (const reason of unusable) await edit(visit.id, reason).expect(400);
    await nurse.post(`/api/nurse/visits/${visit.id}/complete`).expect(200);
    expect((await edit(visit.id, EDITED).expect(409)).body.error.code).toBe('VISIT_COMPLETED');
    expect((await nurse.get(`/api/nurse/visits/${visit.id}`)).body.data.reason).toBe(REASON);
  });

  it('is only for nurses of the same hospital', async () => {
    const { visit, token } = await newVisit(nurse);
    const patient = await openPortal(token);
    for (const [who, status] of [[client(), 401], [patient, 401], [await signIn('admin'), 403], [await signIn('super'), 403], [await signIn('noor-nurse'), 404]] as const) {
      await edit(visit.id, EDITED, who).expect(status);
    }
    expect((await nurse.get(`/api/nurse/visits/${visit.id}`)).body.data.reason).toBe(REASON);
  });
});

describe('privacy of the reason', () => {
  it('never reaches a patient, the public display, administrators, another hospital, the audit log or the server log', async () => {
    const written: unknown[] = [];
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, method).mockImplementation((...args) => void written.push(args));

    const { visit, token } = await newVisit(nurse, { waitingArea: HAYAT.areaA });
    const patient = client();
    const answers = [
      await patient.post('/api/patient/access').send({ token }).expect(200),
      await patient.post('/api/patient/alerts').send({ clientRequestId: crypto.randomUUID() }).expect(201),
    ];
    const [report]: StaffAlert[] = (await nurse.get('/api/nurse/alerts')).body.data;
    await edit(visit.id, `${REASON} ${EDITED}`).expect(200);
    await nurse.post('/api/nurse/visits').send({ reason: REASON.repeat(20) }).expect(400);
    await nurse.post(`/api/nurse/visits/${visit.id}/call`).send({ room: HAYAT.rooms[0] }).expect(200);
    for (const step of ['acknowledge', 'review', 'resolve']) await nurse.patch(`/api/nurse/alerts/${report!.id}/${step}`).expect(200);

    const [admin, boss, noorNurse, noorAdmin] = await Promise.all([signIn('admin'), signIn('super'), signIn('noor-nurse'), signIn('noor-admin')]);
    const read = async (who: Client, ...paths: string[]) => { for (const path of paths) answers.push(await who.get(`/api${path}`).expect(200)); };
    const patientPaths = ['/patient/visit', '/patient/journey', '/patient/alerts', '/patient/notifications', '/patient/hospital'];
    await read(patient, ...patientPaths);
    await read(client(), '/public/calls', '/public/calls/hayat', '/public/calls/noor');
    await read(admin, '/admin/analytics', '/admin/settings', '/auth/me');
    await read(noorAdmin, '/admin/analytics', '/admin/settings');
    await read(boss, '/super-admin/hospitals');
    await read(noorNurse, '/nurse/visits?status=all', '/nurse/alerts', '/nurse/hospital');
    await nurse.post(`/api/nurse/visits/${visit.id}/complete`).expect(200);
    answers.push(await patient.post('/api/patient/feedback').send({ rating: 5 }).expect(201));
    await read(patient, ...patientPaths);
    await read(nurse, `/nurse/visits/${visit.id}/history`);

    for (const { body, headers } of answers) {
      const text = JSON.stringify([body, headers]);
      expect(text).not.toContain(REASON);
      expect(text).not.toMatch(/reason":/i);
    }
    expect(JSON.stringify(await db.select().from(auditLogs))).not.toContain(REASON);
    expect(JSON.stringify(written)).not.toContain(REASON);
  });

  it('is not returned when the text is refused', async () => {
    const text = `${REASON} ${'x'.repeat(150)}`;
    expect(JSON.stringify((await create(text).expect(400)).body)).not.toContain(REASON);
  });

  it('cannot be searched', async () => {
    await newVisit(nurse);
    expect((await nurse.get('/api/nurse/visits').query({ search: REASON.slice(0, 8) }).expect(200)).body.data.visits).toEqual([]);
  });
});

it('gives every demo visit a fictional reason, in both hospitals', async () => {
  for (const { id } of [HAYAT, NOOR]) {
    await resetDemoData(id, null);
    const rows = await db.select({ reason: visits.visitReason }).from(visits).where(eq(visits.hospitalId, id));
    expect(rows.length).toBeGreaterThan(30);
    expect(rows.every(({ reason }) => reason && reason.length >= 3 && reason.length <= 120)).toBe(true);
  }
});
