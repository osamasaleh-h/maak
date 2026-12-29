import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { REPORT_OFF_TEXT } from '../shared/messages.ts';
import { alerts, auditLogs, visits } from '../shared/schema.ts';
import type { HistoryEntry, StaffAlert, StaffVisit, VisitList } from '../shared/types.ts';
import { db } from '../server/database/db.ts';
import { resetDemoData } from '../server/services/demo.service.ts';
import { ageReports, client, HAYAT, newVisit, NOOR, openPortal, REASON, resetDatabase, signIn, type Client } from './helpers.ts';

let nurse: Client;
beforeEach(async () => {
  await resetDatabase();
  nurse = await signIn('nurse');
});

const turn = (id: number, enabled: unknown, who = nurse) => who.patch(`/api/nurse/visits/${id}/report-button`).send({ enabled });
const report = (patient: Client, clientRequestId: string = randomUUID()) => patient.post('/api/patient/alerts').send({ clientRequestId });
const staffView = async (id: number): Promise<StaffVisit> => (await nurse.get(`/api/nurse/visits/${id}`).expect(200)).body.data;
const seenByPatient = async (patient: Client) => (await patient.get('/api/patient/visit').expect(200)).body.data.reportEnabled;
const refusal = { error: { code: 'REPORT_DISABLED', message: REPORT_OFF_TEXT.en } };
const notBooleans = [undefined, null, 0, 1, '', 'false', 'yes', {}, []];

describe('choosing it for a new visit', () => {
  it('is on unless the nurse turns it off', async () => {
    const on = await newVisit(nurse);
    const off = await newVisit(nurse, { reportEnabled: false });
    expect([on.visit.reportEnabled, off.visit.reportEnabled]).toEqual([true, false]);
    expect([await seenByPatient(await openPortal(on.token)), await seenByPatient(await openPortal(off.token))]).toEqual([true, false]);
    const { visits: list }: VisitList = (await nurse.get('/api/nurse/visits')).body.data;
    expect(Object.fromEntries(list.map((v) => [v.publicVisitNumber, v.reportEnabled]))).toEqual({ 'ER-101': true, 'ER-102': false });
  });

  it('refuses anything but true or false', async () => {
    for (const reportEnabled of notBooleans.slice(1)) await nurse.post('/api/nurse/visits').send({ reason: REASON, reportEnabled }).expect(400);
    expect(await db.select().from(visits)).toHaveLength(0);
  });

  it('is the same whatever the priority or reason, and is on for visits from before it existed', async () => {
    for (const body of [{ priority: 1 }, { priority: 5 }, { priority: null }, { reason: 'ألم في الصدر' }]) expect((await newVisit(nurse, body)).visit.reportEnabled).toBe(true);
    const [column] = (await db.execute(sql`select is_nullable, column_default from information_schema.columns where table_name = 'visits' and column_name = 'report_enabled'`)).rows;
    expect(column).toEqual({ is_nullable: 'NO', column_default: 'true' });
  });
});

describe('changing it', () => {
  it('changes nothing else, and records each change once', async () => {
    const first = await newVisit(nurse, { priority: 4, waitingArea: HAYAT.areaA });
    const second = await newVisit(nurse);
    const order = async () => ((await nurse.get('/api/nurse/visits')).body.data as VisitList).visits.map((v) => v.id);
    const before = await order();
    // Priority, stage, place and update time all stay the same.
    expect((await turn(first.visit.id, false).expect(200)).body.data).toEqual({ ...first.visit, reportEnabled: false });
    expect(await order()).toEqual(before);
    await turn(first.visit.id, false).expect(200);
    expect((await turn(first.visit.id, true).expect(200)).body.data).toEqual(first.visit);
    expect(await staffView(second.visit.id)).toEqual(second.visit);

    const history: HistoryEntry[] = (await nurse.get(`/api/nurse/visits/${first.visit.id}/history`)).body.data;
    expect(history.map((h) => [h.action, h.username])).toEqual([['visit.report_on', 'nurse'], ['visit.report_off', 'nurse'], ['visit.created', 'nurse']]);
  });

  it('shows in the history when it was off from the start', async () => {
    const { visit } = await newVisit(nurse, { reportEnabled: false });
    const history: HistoryEntry[] = (await nurse.get(`/api/nurse/visits/${visit.id}/history`)).body.data;
    expect(history.map((h) => h.action)).toEqual(['visit.report_off', 'visit.created']);
  });

  it('refuses unusable input and completed visits', async () => {
    const { visit } = await newVisit(nurse);
    for (const enabled of notBooleans) expect((await turn(visit.id, enabled).expect(400)).body.error.code).toBe('VALIDATION');
    await nurse.post(`/api/nurse/visits/${visit.id}/complete`).expect(200);
    expect((await turn(visit.id, false).expect(409)).body.error.code).toBe('VISIT_COMPLETED');
    expect((await staffView(visit.id)).reportEnabled).toBe(true);
  });

  it('is only for nurses of the same hospital', async () => {
    const { visit, token } = await newVisit(nurse);
    const patient = await openPortal(token);
    for (const [who, status] of [[client(), 401], [patient, 401], [await signIn('admin'), 403], [await signIn('super'), 403], [await signIn('noor-nurse'), 404]] as const) {
      await turn(visit.id, false, who).expect(status);
    }
    expect((await staffView(visit.id)).reportEnabled).toBe(true);
    expect(await db.select().from(auditLogs).where(eq(auditLogs.action, 'visit.report_off'))).toEqual([]);
  });
});

describe('while it is off', () => {
  it('refuses new reports with the guidance, and accepts them again once it is on', async () => {
    const { visit, token } = await newVisit(nurse);
    const patient = await openPortal(token);
    await turn(visit.id, false).expect(200);
    expect((await report(patient).expect(409)).body).toEqual(refusal);
    expect(await db.select().from(alerts)).toHaveLength(0);
    expect(await seenByPatient(patient)).toBe(false);
    await turn(visit.id, true).expect(200);
    expect(await seenByPatient(patient)).toBe(true);
    await report(patient).expect(201);
  });

  it('still confirms a retry of a report that was already stored', async () => {
    const { visit, token } = await newVisit(nurse);
    const patient = await openPortal(token);
    const requestId = randomUUID();
    const stored = (await report(patient, requestId).expect(201)).body.data;
    await turn(visit.id, false).expect(200);
    expect((await report(patient, requestId).expect(200)).body.data.id).toBe(stored.id);
    // A different report is refused for this reason, not for being sent too soon.
    expect((await report(patient).expect(409)).body).toEqual(refusal);
    expect(await db.select().from(alerts)).toHaveLength(1);
  });

  it('leaves an open report, its alarm and its reminder as they were, through to the end', async () => {
    const { visit, token } = await newVisit(nurse);
    const patient = await openPortal(token);
    const { id } = (await report(patient).expect(201)).body.data;
    await ageReports();
    const queue = async () => ((await nurse.get('/api/nurse/alerts')).body.data as StaffAlert[]).map((a) => [a.id, a.status, a.overdue]);
    expect(await queue()).toEqual([[id, 'submitted', true]]);
    await turn(visit.id, false).expect(200);
    expect(await queue()).toEqual([[id, 'submitted', true]]);
    expect(await staffView(visit.id)).toMatchObject({ openReports: 1, newReports: 1 });
    expect((await patient.get('/api/patient/alerts')).body.data[0]).toMatchObject({ id, status: 'submitted', overdue: true });
    for (const step of ['acknowledge', 'review', 'resolve']) await nurse.patch(`/api/nurse/alerts/${id}/${step}`).expect(200);
    expect((await patient.get('/api/patient/alerts')).body.data[0].status).toBe('reviewed');
  });

  it('affects only that visit', async () => {
    const off = await newVisit(nurse, { reportEnabled: false });
    const other = await newVisit(nurse);
    await report(await openPortal(off.token)).expect(409);
    await report(await openPortal(other.token)).expect(201);
  });
});

it('reaches the patient only as one value, and nobody else outside the ward', async () => {
  const { visit, token } = await newVisit(nurse, { reportEnabled: false, waitingArea: HAYAT.areaA });
  const patient = await openPortal(token);
  await nurse.post(`/api/nurse/visits/${visit.id}/call`).send({ room: HAYAT.rooms[0] }).expect(200);
  const [admin, boss, noorNurse, noorAdmin] = await Promise.all([signIn('admin'), signIn('super'), signIn('noor-nurse'), signIn('noor-admin')]);
  const places: [Client, string[]][] = [
    [patient, ['/patient/journey', '/patient/alerts', '/patient/notifications', '/patient/hospital']],
    [client(), ['/public/calls', '/public/calls/hayat', '/public/calls/noor']],
    [admin, ['/admin/analytics', '/admin/settings', '/auth/me']],
    [noorAdmin, ['/admin/analytics', '/admin/settings']],
    [boss, ['/super-admin/hospitals', '/auth/me']],
    [noorNurse, ['/nurse/visits?status=all', '/nurse/alerts', '/nurse/hospital']],
  ];
  for (const [who, paths] of places) {
    for (const path of paths) expect((await who.get(`/api${path}`).expect(200)).text, path).not.toMatch(/report_?(enabled|button|off|on)\b/i);
  }
  const own = (await patient.get('/api/patient/visit').expect(200)).body.data;
  expect(Object.keys(own).filter((key) => /report/i.test(key))).toEqual(['reportEnabled']);
});

it('stays on for every demo visit, in both hospitals', async () => {
  for (const { id } of [HAYAT, NOOR]) {
    await resetDemoData(id, null);
    const rows = await db.select({ on: visits.reportEnabled }).from(visits).where(eq(visits.hospitalId, id));
    expect(rows.length).toBeGreaterThan(30);
    expect(rows.every(({ on }) => on)).toBe(true);
  }
});
