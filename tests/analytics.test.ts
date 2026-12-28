import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { alerts, feedback, visits } from '../shared/schema.ts';
import type { Analytics, VisitList } from '../shared/types.ts';
import { db } from '../server/database/db.ts';
import { client, HAYAT, newVisit, openPortal, resetDatabase, signIn, type Client } from './helpers.ts';

let admin: Client;
beforeEach(async () => {
  await resetDatabase();
  admin = await signIn('admin');
});
const analytics = async (): Promise<Analytics> => (await admin.get('/api/admin/analytics').expect(200)).body.data;
const count = (rows: { status: string; count: number }[], status: string) => rows.find((r) => r.status === status)!.count;

const start = new Date('2026-03-01T09:15:00');
const after = (minutes: number) => new Date(start.getTime() + minutes * 60_000);
let next = 1;
async function visit(values: Partial<typeof visits.$inferInsert>) {
  const [row] = await db.insert(visits).values({ hospitalId: HAYAT.id, publicVisitNumber: `T-${next++}`, tokenExpiry: start, registeredAt: start, ...values }).returning({ id: visits.id });
  return row!.id;
}
const report = (visitId: number, values: Partial<typeof alerts.$inferInsert>) =>
  db.insert(alerts).values({ visitId, clientRequestId: crypto.randomUUID(), submittedAt: start, ...values });

describe('management analytics', () => {
  it('reports missing averages as null, not zero, when there is nothing to measure', async () => {
    const data = await analytics();
    const nothing = { average: null, count: 0 };
    expect(data).toMatchObject({ totalVisits: 0, waitingNow: 0, pendingReports: 0, waitSeconds: nothing, acknowledgmentSeconds: nothing, satisfaction: nothing });
    expect(data.period.from).toBeNull();
    expect(data.visitsByHour).toEqual(Array(24).fill(0));
  });

  it('calculates every number from the stored records', async () => {
    const a = await visit({ currentStatus: 'completed', waitingStartedAt: after(10), calledAt: after(40), completedAt: after(90) });
    const b = await visit({ currentStatus: 'called', waitingStartedAt: after(0), calledAt: after(60), registeredAt: new Date('2026-03-02T21:59:00') });
    // Still waiting, and never waited: neither has a finished wait to average.
    const c = await visit({ currentStatus: 'waiting', waitingStartedAt: after(0) });
    await visit({ currentStatus: 'registered' });
    await report(a, { status: 'reviewed', acknowledgedAt: after(2), reviewedAt: after(5) });
    await report(b, { status: 'acknowledged', acknowledgedAt: after(5) });
    await report(c, { status: 'submitted' });
    await db.insert(feedback).values([{ visitId: a, rating: 5 }, { visitId: b, rating: 2 }]);

    const data = await analytics();
    expect(data).toMatchObject({
      totalVisits: 4,
      waitingNow: 1,
      pendingReports: 1,
      waitSeconds: { average: 45 * 60, count: 2 },
      acknowledgmentSeconds: { average: 3.5 * 60, count: 2 },
      satisfaction: { average: 3.5, count: 2 },
    });
    expect(data.period.from).toBe(start.toISOString());
    // Local hours of the server, although the database runs in UTC.
    expect(data.visitsByHour[9]).toBe(3);
    expect(data.visitsByHour[21]).toBe(1);
    expect(data.visitsByHour.reduce((x, y) => x + y)).toBe(4);
    expect(Object.fromEntries(data.visitStatuses.map((s) => [s.status, s.count]))).toEqual({
      registered: 1, assessed: 0, waiting: 1, called: 1, in_examination: 0, additional_tests: 0, completed: 1,
    });
    expect(Object.fromEntries(data.reportStatuses.map((s) => [s.status, s.count]))).toEqual({ submitted: 1, acknowledged: 1, under_review: 0, reviewed: 1 });
  });

  it('follows live activity from registration to rating', async () => {
    const nurse = await signIn('nurse');
    const { visit: created, token } = await newVisit(nurse);
    const patient = await openPortal(token);
    expect(await analytics()).toMatchObject({ totalVisits: 1, waitingNow: 1 });
    await nurse.post(`/api/nurse/visits/${created.id}/call`).send({ room: 1 }).expect(200);
    await nurse.post(`/api/nurse/visits/${created.id}/complete`).expect(200);
    await patient.post('/api/patient/feedback').send({ rating: 3 }).expect(201);
    const data = await analytics();
    expect(data).toMatchObject({ waitingNow: 0, waitSeconds: { count: 1 }, satisfaction: { average: 3, count: 1 } });
    expect(count(data.visitStatuses, 'completed')).toBe(1);
  });

  it('contains totals only, with no visit numbers', async () => {
    await newVisit(await signIn('nurse'));
    expect(JSON.stringify(await analytics())).not.toContain('ER-');
  });

  it('is for administrators only, and only for reading', async () => {
    await client().get('/api/admin/analytics').expect(401);
    const nurse = await signIn('nurse');
    await nurse.get('/api/admin/analytics').expect(403);
    await (await openPortal((await newVisit(nurse)).token)).get('/api/admin/analytics').expect(401);
    await admin.post('/api/admin/analytics').send({}).expect(404);
  });
});

describe('seeded history', () => {
  it('fills analytics without reaching the active list or the public display', async () => {
    await admin.post('/api/admin/demo-reset').expect(200);
    const data = await analytics();
    expect(data.totalVisits).toBe(66);
    expect(data.waitingNow).toBe(2);
    expect(data.pendingReports).toBe(1);
    expect(count(data.visitStatuses, 'completed')).toBe(61);
    expect(data.satisfaction.count).toBeGreaterThan(20);
    expect(data.acknowledgmentSeconds.count).toBeGreaterThan(10);

    const list: VisitList = (await (await signIn('nurse')).get('/api/nurse/visits').expect(200)).body.data;
    expect(list.visits.map((v) => v.publicVisitNumber).sort()).toEqual(['ER-102', 'ER-103', 'ER-104', 'ER-105', 'ER-106']);
    expect(list.summary).toMatchObject({ active: 5, recentlyCalled: 1 });
    const display = (await client().get('/api/public/calls').expect(200)).body.data;
    for (const call of [display.current, ...display.recent]) expect(call.publicVisitNumber).toMatch(/^ER-10[1-6]$/);
  });

  it('has every past visit in a believable order, finished before today', async () => {
    await admin.post('/api/admin/demo-reset').expect(200);
    // Compared with the start of today: a visit that began two evenings ago can end early yesterday.
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const { rows } = await db.execute(sql`select count(*)::int as n from visits where public_visit_number < 'ER-101'
      and registered_at < waiting_started_at and waiting_started_at < called_at and called_at < completed_at and completed_at < ${today.toISOString()}::timestamptz`);
    expect(rows).toEqual([{ n: 60 }]);
  });
});
