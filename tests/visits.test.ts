import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { callEvents, statusUpdates, visits } from '../shared/schema.ts';
import type { JourneyStage, StaffVisit } from '../shared/types.ts';
import { db } from '../server/database/db.ts';
import { client, HAYAT, newVisit, openPortal, resetDatabase, signIn, type Client } from './helpers.ts';

const AREA_A = { id: HAYAT.areaA, mapKey: 'waiting-a', name: { ar: 'منطقة الانتظار A', en: 'Waiting Area A' } };
let nurse: Client;
beforeEach(async () => {
  await resetDatabase();
  nurse = await signIn('nurse');
});

describe('creating visits and QR access', () => {
  it('creates a visit with a public number, a separate private token and a QR code', async () => {
    const created = await newVisit(nurse, { waitingArea: HAYAT.areaA, priority: 3 });
    expect(created.visit).toMatchObject({ publicVisitNumber: 'ER-101', status: 'waiting', waitingArea: AREA_A, priority: 3 });
    expect(created.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(created.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    const [row] = await db.select().from(visits);
    expect(JSON.stringify(row)).not.toContain(created.token);
  });

  it('gives simultaneous visits different numbers', async () => {
    const made = await Promise.all([1, 2, 3, 4, 5].map(() => newVisit(nurse)));
    expect(new Set(made.map((m) => m.visit.publicVisitNumber)).size).toBe(5);
  });

  it('refuses invalid tokens, including the public visit number', async () => {
    await newVisit(nurse);
    for (const token of ['ER-101', 'A'.repeat(43), '', null]) {
      const res = await client().post('/api/patient/access').send({ token }).expect(401);
      expect(res.body.error.code).toBe('TOKEN_INVALID');
    }
  });

  it('refuses expired tokens', async () => {
    const { token } = await newVisit(nurse);
    await db.update(visits).set({ tokenExpiry: new Date(Date.now() - 1000) });
    const res = await client().post('/api/patient/access').send({ token }).expect(410);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('shows each patient only their own visit', async () => {
    const one = await newVisit(nurse);
    const two = await newVisit(nurse);
    const patientOne = await openPortal(one.token);
    const patientTwo = await openPortal(two.token);
    await nurse.post(`/api/nurse/visits/${two.visit.id}/call`).send({ room: 3 }).expect(200);

    const mine = await patientOne.get(`/api/patient/visit?visitId=${two.visit.id}`).expect(200);
    expect(mine.body.data.publicVisitNumber).toBe(one.visit.publicVisitNumber);
    expect((await patientOne.get('/api/patient/notifications')).body.data).toEqual([]);
    const [theirs] = (await patientTwo.get('/api/patient/notifications')).body.data;
    await patientOne.patch(`/api/patient/notifications/${theirs.id}/read`).expect(404);
    await patientTwo.patch(`/api/patient/notifications/${theirs.id}/read`).expect(200);
  });

  it('never sends priority or staff details to the patient', async () => {
    const { token } = await newVisit(nurse, { priority: 1 });
    const res = await (await openPortal(token)).get('/api/patient/visit').expect(200);
    expect(Object.keys(res.body.data).sort()).toEqual(
      ['assignedRoom', 'feedbackGiven', 'publicVisitNumber', 'registeredAt', 'reportEnabled', 'serverTime', 'status', 'updatedAt', 'waitingArea'],
    );
  });

  it('cuts off old links and open devices when access is regenerated or revoked', async () => {
    const { visit, token } = await newVisit(nurse);
    const patient = await openPortal(token);
    const res = await nurse.post(`/api/nurse/visits/${visit.id}/regenerate-token`).expect(200);
    await patient.get('/api/patient/visit').expect(401);
    await client().post('/api/patient/access').send({ token }).expect(401);

    const second = await openPortal(res.body.data.patientUrl.split('/').pop());
    const revoked = await nurse.post(`/api/nurse/visits/${visit.id}/revoke-token`).expect(200);
    expect(revoked.body.data.tokenActive).toBe(false);
    await second.get('/api/patient/visit').expect(401);
  });
});

describe('managing visits', () => {
  const journey = async (patient: Client): Promise<Record<string, string>> => {
    const stages: JourneyStage[] = (await patient.get('/api/patient/journey').expect(200)).body.data;
    return Object.fromEntries(stages.map((s) => [s.status, s.state]));
  };

  it('updates the patient journey, including skipped and repeated stages', async () => {
    const { visit, token } = await newVisit(nurse);
    const patient = await openPortal(token);
    expect(await journey(patient)).toMatchObject({ registered: 'completed', assessed: 'completed', waiting: 'current', called: 'upcoming' });

    const move = (status: string) => nurse.patch(`/api/nurse/visits/${visit.id}/status`).send({ status }).expect(200);
    await move('additional_tests');
    expect(await journey(patient)).toMatchObject({ called: 'skipped', in_examination: 'skipped', additional_tests: 'current' });
    await move('in_examination');
    expect(await journey(patient)).toMatchObject({ in_examination: 'current', additional_tests: 'completed', completed: 'upcoming' });
  });

  it('records history for changes, but not for repeats of the same stage', async () => {
    const { visit } = await newVisit(nurse, { status: 'registered' });
    for (const status of ['waiting', 'waiting']) await nurse.patch(`/api/nurse/visits/${visit.id}/status`).send({ status }).expect(200);
    const rows = await db.select().from(statusUpdates).where(eq(statusUpdates.visitId, visit.id));
    expect(rows.map((r) => [r.previousStatus, r.newStatus])).toEqual([[null, 'registered'], ['registered', 'waiting']]);
    const history = await nurse.get(`/api/nurse/visits/${visit.id}/history`).expect(200);
    expect(history.body.data[0]).toMatchObject({ action: 'visit.status', username: 'nurse', details: { from: 'registered', to: 'waiting' } });
  });

  it('changes priority only by hand, and only within range', async () => {
    const { visit } = await newVisit(nurse);
    const set = (priority: unknown) => nurse.patch(`/api/nurse/visits/${visit.id}/priority`).send({ priority });
    expect((await set(2).expect(200)).body.data.priority).toBe(2);
    expect((await set(null).expect(200)).body.data.priority).toBeNull();
    await set(9).expect(400);
  });

  it('calls a patient once per click, stores the event and notifies them', async () => {
    const { visit, token } = await newVisit(nurse);
    const patient = await openPortal(token);
    const call = (room: number) => nurse.post(`/api/nurse/visits/${visit.id}/call`).send({ room });
    await Promise.all([call(3).expect(200), call(3).expect(200)]);
    expect(await db.select().from(callEvents)).toHaveLength(1);

    const notifications = (await patient.get('/api/patient/notifications')).body.data;
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({ type: 'called', messageAr: 'يرجى التوجه إلى غرفة الفحص رقم 3.', messageEn: 'Please proceed to examination room 3.' });
    expect((await patient.get('/api/patient/visit')).body.data).toMatchObject({ status: 'called', assignedRoom: { id: 3, mapKey: 'room-3', name: { ar: 'غرفة الفحص 3', en: 'Examination Room 3' } } });

    await call(2).expect(200);
    expect(await db.select().from(callEvents)).toHaveLength(2);
    await call(7).expect(404);
    await call(0).expect(400);
  });

  it('cannot skip the calling and completion rules through the status endpoint', async () => {
    const { visit } = await newVisit(nurse);
    for (const status of ['called', 'completed', 'cured']) {
      await nurse.patch(`/api/nurse/visits/${visit.id}/status`).send({ status }).expect(400);
    }
  });

  describe('no response to a call', () => {
    const noResponse = (id: number) => nurse.post(`/api/nurse/visits/${id}/no-response`);

    it('returns the patient to waiting, clears the room and records it', async () => {
      const { visit, token } = await newVisit(nurse, { waitingArea: HAYAT.areaA, priority: 3 });
      const patient = await openPortal(token);
      await nurse.post(`/api/nurse/visits/${visit.id}/call`).send({ room: 3 }).expect(200);
      const res = await noResponse(visit.id).expect(200);
      expect(res.body.data).toMatchObject({
        status: 'waiting', assignedRoom: null, calledAt: null, completedAt: null, waitingArea: AREA_A, priority: 3, waitingStartedAt: visit.waitingStartedAt,
      });

      expect((await patient.get('/api/patient/visit')).body.data).toMatchObject({ status: 'waiting', assignedRoom: null, waitingArea: AREA_A });
      expect(await journey(patient)).toMatchObject({ waiting: 'current', called: 'upcoming', completed: 'upcoming' });
      const history = (await nurse.get(`/api/nurse/visits/${visit.id}/history`)).body.data;
      expect(history[0]).toMatchObject({ action: 'visit.no_response', username: 'nurse', details: { roomAr: 'غرفة الفحص 3', roomEn: 'Examination Room 3' } });
      expect((await client().get('/api/public/calls')).body.data.current).toBeNull();
    });

    it('lets the patient be called again, with only the new call unread', async () => {
      const { visit, token } = await newVisit(nurse);
      const patient = await openPortal(token);
      await nurse.post(`/api/nurse/visits/${visit.id}/call`).send({ room: 3 }).expect(200);
      await noResponse(visit.id).expect(200);
      await nurse.post(`/api/nurse/visits/${visit.id}/call`).send({ room: 1 }).expect(200);
      const unread = (await patient.get('/api/patient/notifications')).body.data.filter((n: { readAt: string | null }) => !n.readAt);
      expect(unread.map((n: { messageEn: string }) => n.messageEn)).toEqual(['Please proceed to examination room 1.']);
    });

    it('works only while the visit is called, once, and only for nurses', async () => {
      const { visit, token } = await newVisit(nurse);
      expect((await noResponse(visit.id).expect(409)).body.error.code).toBe('NOT_CALLED');
      await nurse.post(`/api/nurse/visits/${visit.id}/call`).send({ room: 2 }).expect(200);
      const admin = await signIn('admin');
      await admin.post(`/api/nurse/visits/${visit.id}/no-response`).expect(403);
      await (await openPortal(token)).post(`/api/nurse/visits/${visit.id}/no-response`).expect(401);
      const both = await Promise.all([noResponse(visit.id), noResponse(visit.id)]);
      expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
      await nurse.post(`/api/nurse/visits/${visit.id}/complete`).expect(200);
      expect((await noResponse(visit.id).expect(409)).body.error.code).toBe('VISIT_COMPLETED');
      await noResponse(9999).expect(404);
    });
  });

  it('completes a visit once and locks it, while the patient can still open it', async () => {
    const { visit, token } = await newVisit(nurse);
    const patient = await openPortal(token);
    await nurse.post(`/api/nurse/visits/${visit.id}/complete`).expect(200);
    await nurse.post(`/api/nurse/visits/${visit.id}/complete`).expect(409);
    await nurse.post(`/api/nurse/visits/${visit.id}/call`).send({ room: 1 }).expect(409);
    expect((await patient.get('/api/patient/visit').expect(200)).body.data.status).toBe('completed');
  });

  it('searches and filters', async () => {
    const a = await newVisit(nurse, { waitingArea: HAYAT.areaA });
    await newVisit(nurse, { waitingArea: HAYAT.areaB, status: 'registered' });
    await nurse.post(`/api/nurse/visits/${a.visit.id}/complete`).expect(200);
    const list = async (query: string) =>
      (await nurse.get(`/api/nurse/visits?${query}`).expect(200)).body.data.visits.map((v: StaffVisit) => v.publicVisitNumber);
    expect(await list('')).toEqual(['ER-102']);
    expect(await list('status=all&search=er-101')).toEqual(['ER-101']);
    expect(await list('status=all&area=2')).toEqual(['ER-102']);
    expect(await list('status=all&search=%25')).toEqual([]);
    await nurse.get('/api/nurse/visits?status=bad').expect(400);
    await nurse.get('/api/nurse/visits/9999').expect(404);
    await nurse.get('/api/nurse/visits/abc').expect(400);
  });
});
