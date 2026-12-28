import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PublicCalls, StaffVisit } from '../shared/types.ts';
import { db } from '../server/database/db.ts';
import { client, newVisit, openPortal, resetDatabase, signIn, type Client } from './helpers.ts';

const room = (n: number) => ({ ar: `غرفة الفحص ${n}`, en: `Examination Room ${n}` });
let nurse: Client;
beforeEach(async () => {
  await resetDatabase();
  nurse = await signIn('nurse');
});
const calls = async (): Promise<PublicCalls> => (await client().get('/api/public/calls').expect(200)).body.data;
const call = (id: number, room: number) => nurse.post(`/api/nurse/visits/${id}/call`).send({ room }).expect(200);

describe('public waiting-room display', () => {
  it('is empty before anyone is called', async () => {
    await newVisit(nurse);
    expect(await calls()).toMatchObject({ current: null, recent: [] });
  });

  it('exposes only the visit number, room and call time', async () => {
    const { visit, token } = await newVisit(nurse, { priority: 1 });
    const patient = await openPortal(token);
    await patient.post('/api/patient/alerts').send({ clientRequestId: crypto.randomUUID() }).expect(201);
    await call(visit.id, 3);
    const data = await calls();
    expect(Object.keys(data).sort()).toEqual(['current', 'hospital', 'recent', 'serverTime']);
    expect(Object.keys(data.current!).sort()).toEqual(['calledAt', 'id', 'publicVisitNumber', 'room']);
    expect(data.current).toMatchObject({ publicVisitNumber: 'ER-101', room: room(3) });
  });

  it('moves earlier calls to the history and gives a repeated call a new id', async () => {
    const one = await newVisit(nurse);
    const two = await newVisit(nurse);
    await call(one.visit.id, 1);
    const first = (await calls()).current!;
    await call(two.visit.id, 2);
    expect(await calls()).toMatchObject({ current: { publicVisitNumber: 'ER-102' }, recent: [{ publicVisitNumber: 'ER-101', room: room(1) }] });

    await call(one.visit.id, 3);
    const data = await calls();
    expect(data.current).toMatchObject({ publicVisitNumber: 'ER-101', room: room(3) });
    expect(data.current!.id).toBeGreaterThan(first.id);
    expect(data.recent.map((c) => c.publicVisitNumber)).toEqual(['ER-102']);
  });

  it('stops showing a call as current once the patient has gone in, and drops old calls', async () => {
    const { visit } = await newVisit(nurse);
    await call(visit.id, 1);
    await nurse.patch(`/api/nurse/visits/${visit.id}/status`).send({ status: 'in_examination' }).expect(200);
    expect(await calls()).toMatchObject({ current: null, recent: [{ publicVisitNumber: 'ER-101' }] });
    await db.execute(sql`update call_events set created_at = now() - interval '4 hours'`);
    expect(await calls()).toMatchObject({ current: null, recent: [] });
  });

  it('tells staff which patients have not opened the portal', async () => {
    const { visit, token } = await newVisit(nurse);
    const opened = async () => ((await nurse.get(`/api/nurse/visits/${visit.id}`)).body.data as StaffVisit).portalOpened;
    expect(await opened()).toBe(false);
    await openPortal(token);
    expect(await opened()).toBe(true);
  });
});
