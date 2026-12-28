import { beforeEach, describe, expect, it } from 'vitest';
import type { PatientNotification, VisitAccess } from '../shared/types.ts';
import { client, HAYAT, newVisit, openPortal, resetDatabase, signIn, type Client } from './helpers.ts';

let nurse: Client;
let patient: Client;
let created: VisitAccess & { token: string };
beforeEach(async () => {
  await resetDatabase();
  nurse = await signIn('nurse');
  created = await newVisit(nurse, { waitingArea: HAYAT.areaA });
  patient = await openPortal(created.token);
});
const list = async (agent = patient): Promise<PatientNotification[]> => (await agent.get('/api/patient/notifications').expect(200)).body.data;
const unread = async (agent = patient) => (await list(agent)).filter((n) => !n.readAt).map((n) => n.type);
const read = (upToId: unknown, agent = patient) => agent.patch('/api/patient/notifications/read').send({ upToId });
const call = (room: number) => nurse.post(`/api/nurse/visits/${created.visit.id}/call`).send({ room }).expect(200);
const move = (area: number) => nurse.patch(`/api/nurse/visits/${created.visit.id}/location`).send({ waitingArea: area }).expect(200);

describe('reading the notification list', () => {
  it('marks what was seen as read, and leaves later ones unread', async () => {
    await move(HAYAT.areaB);
    const [seen] = await list();
    await move(HAYAT.areaA);
    await read(seen!.id).expect(200);
    expect((await list()).map((n) => n.readAt === null)).toEqual([true, false]);
  });

  it('never dismisses an active call, but clears it once the call is over', async () => {
    await move(HAYAT.areaB);
    await call(2);
    const newest = (await list())[0]!.id;
    await read(newest).expect(200);
    expect(await unread()).toEqual(['called']);
    await nurse.patch(`/api/nurse/visits/${created.visit.id}/status`).send({ status: 'in_examination' }).expect(200);
    await read(newest).expect(200);
    expect(await unread()).toEqual([]);
  });

  it('keeps only the newest of two calls active', async () => {
    await call(1);
    await call(3);
    const all = await list();
    await read(all[0]!.id).expect(200);
    expect((await list()).filter((n) => !n.readAt).map((n) => n.id)).toEqual([all[0]!.id]);
  });

  it('does not duplicate or change anything when repeated', async () => {
    await move(HAYAT.areaB);
    const [one] = await list();
    await read(one!.id).expect(200);
    const first = await list();
    await read(one!.id).expect(200);
    await list();
    expect(await list()).toEqual(first);
    expect(first).toHaveLength(1);
  });

  it('touches only the own visit, rejects invalid input and needs a patient session', async () => {
    const other = await newVisit(nurse, { waitingArea: HAYAT.areaA });
    const neighbour = await openPortal(other.token);
    await nurse.patch(`/api/nurse/visits/${other.visit.id}/location`).send({ waitingArea: HAYAT.areaB }).expect(200);
    await read(1_000_000).expect(200);
    expect(await unread(neighbour)).toEqual(['area_changed']);
    for (const bad of [undefined, 0, -1, 1.5, '3', null]) await read(bad).expect(400);
    for (const agent of [client(), nurse, await signIn('admin')]) await read(1, agent).expect(401);
  });
});
