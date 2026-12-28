import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { alerts } from '../shared/schema.ts';
import type { StaffAlert, StaffVisit, VisitAccess } from '../shared/types.ts';
import { config, envSchema } from '../server/config.ts';
import { db } from '../server/database/db.ts';
import { reminderState } from '../server/utils/reminder.ts';
import { ageReports, newVisit, openPortal, resetDatabase, signIn, type Client } from './helpers.ts';

let nurse: Client;
let patient: Client;
let created: VisitAccess & { token: string };
beforeEach(async () => {
  await resetDatabase();
  nurse = await signIn('nurse');
  created = await newVisit(nurse, { priority: 4 });
  patient = await openPortal(created.token);
});
const report = (clientRequestId: string = randomUUID()) => patient.post('/api/patient/alerts').send({ clientRequestId });
const step = (id: number, name: string) => nurse.patch(`/api/nurse/alerts/${id}/${name}`);

describe('condition change reports', () => {
  it('travels from patient to nurse and back with a timestamp at every step', async () => {
    const { id } = (await report().expect(201)).body.data;
    const [seen]: StaffAlert[] = (await nurse.get('/api/nurse/alerts').expect(200)).body.data;
    expect(seen).toMatchObject({ id, status: 'submitted', publicVisitNumber: 'ER-101' });

    const patientView = async () => (await patient.get('/api/patient/alerts').expect(200)).body.data[0];
    await step(id, 'acknowledge').expect(200);
    expect(await patientView()).toMatchObject({ status: 'acknowledged', acknowledgedAt: expect.any(String), reviewedAt: null });
    await step(id, 'review').expect(200);
    expect(await patientView()).toMatchObject({ status: 'under_review', reviewStartedAt: expect.any(String), reviewedAt: null });
    await step(id, 'resolve').expect(200);
    const final = await patientView();
    expect(final).toMatchObject({ status: 'reviewed', reviewedAt: expect.any(String) });
    expect(Object.keys(final)).not.toContain('reviewedBy');

    const [row] = await db.select().from(alerts);
    expect(row).toMatchObject({ acknowledgedBy: 1, reviewedBy: 1 });
    const types = (await patient.get('/api/patient/notifications')).body.data.map((n: { type: string }) => n.type);
    expect(types).toEqual(['report_reviewed', 'report_acknowledged']);
  });

  it('never changes priority or stage by itself', async () => {
    await report().expect(201);
    const visit = (await nurse.get(`/api/nurse/visits/${created.visit.id}`)).body.data;
    expect(visit).toMatchObject({ priority: 4, status: 'waiting', openReports: 1, newReports: 1 });
  });

  it('counts reports against the right visit', async () => {
    const other = await newVisit(nurse);
    const otherPatient = await openPortal(other.token);
    await otherPatient.post('/api/patient/alerts').send({ clientRequestId: randomUUID() }).expect(201);
    const { visits, summary } = (await nurse.get('/api/nurse/visits').expect(200)).body.data;
    const counts = Object.fromEntries(visits.map((v: StaffVisit) => [v.publicVisitNumber, [v.openReports, v.newReports]]));
    expect(counts).toEqual({ 'ER-101': [0, 0], 'ER-102': [1, 1] });
    expect(summary).toMatchObject({ active: 2, pendingReports: 1, acknowledgedReports: 0 });
  });

  it('stores one report when the phone retries, even at the same moment', async () => {
    const requestId = randomUUID();
    const results = await Promise.all([report(requestId), report(requestId), report(requestId)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect(await db.select().from(alerts)).toHaveLength(1);
  });

  it('refuses rapid repeats but accepts a later report while the first is still open', async () => {
    await report().expect(201);
    const tooSoon = await report().expect(429);
    expect(tooSoon.body.error).toMatchObject({ code: 'REPORT_COOLDOWN', retryAfterSeconds: expect.any(Number) });
    await ageReports();
    await report().expect(201);
    expect(await db.select().from(alerts)).toHaveLength(2);
  });

  it('enforces the order of steps and lets only one of two clicks win', async () => {
    const { id } = (await report().expect(201)).body.data;
    await step(id, 'resolve').expect(409);
    const both = await Promise.all([step(id, 'acknowledge'), step(id, 'acknowledge')]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    await step(999, 'acknowledge').expect(404);
  });

  it('cannot be advanced by the patient', async () => {
    const { id } = (await report().expect(201)).body.data;
    await patient.patch(`/api/nurse/alerts/${id}/acknowledge`).expect(401);
  });

  it('blocks completing a visit until its reports are reviewed', async () => {
    const { id } = (await report().expect(201)).body.data;
    const complete = () => nurse.post(`/api/nurse/visits/${created.visit.id}/complete`);
    expect((await complete().expect(409)).body.error.code).toBe('OPEN_REPORTS');
    for (const name of ['acknowledge', 'review', 'resolve']) await step(id, name).expect(200);
    await complete().expect(200);
    await ageReports();
    expect((await report().expect(409)).body.error.code).toBe('VISIT_COMPLETED');
  });

  it('rejects malformed requests', async () => {
    await patient.post('/api/patient/alerts').send({ clientRequestId: 'x' }).expect(400);
    await patient.post('/api/patient/alerts').set('Content-Type', 'application/json').send('{bad').expect(400);
  });
});

describe('reports nobody has acknowledged', () => {
  const configured = config.REPORT_REMINDER_SECONDS;
  beforeEach(() => { config.REPORT_REMINDER_SECONDS = 120; });
  afterEach(() => { config.REPORT_REMINDER_SECONDS = configured; });

  const now = new Date('2026-01-01T12:00:00Z');
  const overdue = (seconds: number, limit = 120, status: 'submitted' | 'acknowledged' = 'submitted') =>
    reminderState({ status, submittedAt: new Date(now.getTime() - seconds * 1000) }, now, limit).overdue;

  it('is overdue from exactly the configured time, and never after acknowledgment', () => {
    expect([0, 119, 120, 5000].map((s) => overdue(s))).toEqual([false, false, true, true]);
    expect([29, 30].map((s) => overdue(s, 30))).toEqual([false, true]);
    expect(overdue(5000, 120, 'acknowledged')).toBe(false);
  });

  it('reads the reminder time from the environment, defaults to 120 and rejects unusable values', () => {
    const parse = (value?: string) => envSchema.safeParse({ DATABASE_URL: 'x', MULTI_DATABASE_URL: 'y', REPORT_REMINDER_SECONDS: value });
    expect(parse().data?.REPORT_REMINDER_SECONDS).toBe(120);
    expect(parse('45').data?.REPORT_REMINDER_SECONDS).toBe(45);
    for (const bad of ['', '0', '-5', '9', '3601', '1.5', 'soon']) expect(parse(bad).success).toBe(false);
  });

  it('lets the server decide for both nurse and patient', async () => {
    await report().expect(201);
    await ageReports();
    const flags = async () => [
      (await patient.get('/api/patient/alerts').expect(200)).body.data[0].overdue,
      (await nurse.get('/api/nurse/alerts').expect(200)).body.data[0].overdue,
    ];
    expect(await flags()).toEqual([true, true]);
    config.REPORT_REMINDER_SECONDS = 600;
    expect(await flags()).toEqual([false, false]);
  });

  it('gives patient and nurse the server-measured time, and clears it once acknowledged', async () => {
    const { id } = (await report().expect(201)).body.data;
    const views = async () => [
      (await patient.get('/api/patient/alerts').expect(200)).body.data[0],
      (await nurse.get('/api/nurse/alerts').expect(200)).body.data[0],
    ];
    for (const view of await views()) expect(view.overdue).toBe(false);

    await ageReports();
    for (const view of await views()) {
      expect(view.unacknowledgedSeconds).toBeGreaterThanOrEqual(300);
      expect(view.unacknowledgedSeconds).toBeLessThan(310);
    }
    const visit = (await nurse.get(`/api/nurse/visits/${created.visit.id}`)).body.data;
    expect(visit).toMatchObject({ priority: 4, status: 'waiting' });

    await step(id, 'acknowledge').expect(200);
    for (const view of await views()) expect(view).toMatchObject({ unacknowledgedSeconds: null, overdue: false });
  });
});
