import { eq } from 'drizzle-orm';
import type { Router } from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import { alerts, callEvents, feedback, hospitals, notifications, rooms, users, visits, waitingAreas } from '../shared/schema.ts';
import type { Analytics, HospitalInfo, PublicCalls, StaffAlert, StaffVisit, VisitList } from '../shared/types.ts';
import { db } from '../server/database/db.ts';
import { adminRoutes } from '../server/routes/admin.routes.ts';
import { nurseRoutes } from '../server/routes/nurse.routes.ts';
import { patientRoutes } from '../server/routes/patient.routes.ts';
import { addDemoHospitals } from '../server/services/demo.service.ts';
import { client, HAYAT, newVisit, NOOR, openPortal, REASON, resetDatabase, signIn, type Client } from './helpers.ts';

let nurse: Client;
let noorNurse: Client;
let theirs: Awaited<ReturnType<typeof newVisit>>;
let theirPatient: Client;
let theirReport: number;
beforeEach(async () => {
  await resetDatabase();
  [nurse, noorNurse] = await Promise.all([signIn('nurse'), signIn('noor-nurse')]);
  theirs = await newVisit(noorNurse, { waitingArea: NOOR.area });
  theirPatient = await openPortal(theirs.token);
  theirReport = (await theirPatient.post('/api/patient/alerts').send({ clientRequestId: crypto.randomUUID() }).expect(201)).body.data.id;
});

type Method = 'get' | 'post' | 'patch';
const routesOf = (router: Router) => [...new Set(router.stack.flatMap(({ route }) =>
  (route ? (route as unknown as { stack: { method: string }[] }).stack.map(({ method }) => `${method} ${route.path}`) : [])))].sort();
const everything = async () => JSON.stringify(await Promise.all([visits, alerts, callEvents, notifications, feedback, rooms, waitingAreas, hospitals].map((table) => db.select().from(table as typeof visits).orderBy(table.id))));

/** Every nurse endpoint that names a record. `state` puts the other hospital's visit where the action would work. */
const byId: [string, object?, 'called'?][] = [
  ['get /visits/:id'], ['get /visits/:id/history'],
  ['patch /visits/:id/reason', { reason: 'سبب آخر' }],
  ['patch /visits/:id/report-button', { enabled: false }],
  ['patch /visits/:id/status', { status: 'assessed' }], ['patch /visits/:id/priority', { priority: 1 }], ['patch /visits/:id/location', { waitingArea: HAYAT.areaA }],
  ['post /visits/:id/call', { room: HAYAT.rooms[0] }], ['post /visits/:id/no-response', {}, 'called'], ['post /visits/:id/complete', {}, 'called'],
  ['post /visits/:id/regenerate-token', {}], ['post /visits/:id/revoke-token', {}],
  ['patch /alerts/:id/acknowledge', {}], ['patch /alerts/:id/review', {}], ['patch /alerts/:id/resolve', {}],
];

describe('another hospital\'s records', () => {
  it('has a test for every private endpoint', () => {
    const lists = ['get /alerts', 'get /hospital', 'get /visits', 'post /visits'];
    expect(routesOf(nurseRoutes())).toEqual([...byId.map(([route]) => route), ...lists].sort());
    expect(routesOf(adminRoutes())).toEqual([
      'get /analytics', 'get /settings', 'patch /settings/contact', 'patch /settings/rooms/:id', 'patch /settings/waiting-areas/:id',
      'post /demo-reset', 'post /settings/rooms', 'post /settings/waiting-areas',
    ]);
    expect(routesOf(patientRoutes())).toEqual([
      'get /alerts', 'get /hospital', 'get /journey', 'get /notifications', 'get /visit',
      'patch /notifications/:id/read', 'patch /notifications/read', 'post /access', 'post /alerts', 'post /feedback',
    ]);
  });

  it.each(byId)('answers 404 and changes nothing: %s', async (route, body, state) => {
    if (state === 'called') {
      await db.update(alerts).set({ status: 'reviewed' });
      await noorNurse.post(`/api/nurse/visits/${theirs.visit.id}/call`).send({ room: NOOR.rooms[0] }).expect(200);
    }
    // Reports move one step at a time, so put this one where the step would be accepted.
    if (route.endsWith('/review')) await db.update(alerts).set({ status: 'acknowledged' });
    if (route.endsWith('/resolve')) await db.update(alerts).set({ status: 'under_review' });
    const [method, path] = route.split(' ') as [Method, string];
    const id = path.startsWith('/alerts') ? theirReport : theirs.visit.id;
    const before = await everything();
    const refused = await nurse[method](`/api/nurse${path.replace(':id', String(id))}`).send(body).expect(404);
    const missing = await nurse[method](`/api/nurse${path.replace(':id', '9999')}`).send(body).expect(404);
    // Not even a hint that the record exists somewhere else.
    expect(refused.body).toEqual(missing.body);
    expect(await everything()).toBe(before);
    // The same request works for the hospital that owns it.
    const own = path.endsWith('/location') ? { waitingArea: null } : path.endsWith('/call') ? { room: NOOR.rooms[1] } : body;
    await noorNurse[method](`/api/nurse${path.replace(':id', String(id))}`).send(own).expect(200);
  });
});

describe('lists and totals', () => {
  it('never include the other hospital, whatever is searched or sent', async () => {
    await noorNurse.post(`/api/nurse/visits/${theirs.visit.id}/call`).send({ room: NOOR.rooms[0] }).expect(200);
    for (const query of ['', '?status=all', '?status=all&search=ER-101', `?area=${NOOR.area}`, `?status=all&hospitalId=${NOOR.id}`]) {
      const list: VisitList = (await nurse.get(`/api/nurse/visits${query}`).expect(200)).body.data;
      expect(list.visits).toEqual([]);
      expect(Object.values(list.summary).every((n) => n === 0)).toBe(true);
    }
    expect((await nurse.get('/api/nurse/alerts').expect(200)).body.data).toEqual([]);
    expect((await noorNurse.get('/api/nurse/alerts')).body.data.map((a: StaffAlert) => a.id)).toEqual([theirReport]);
    const mine: VisitList = (await noorNurse.get('/api/nurse/visits').expect(200)).body.data;
    expect(mine.summary).toMatchObject({ active: 1, pendingReports: 1, recentlyCalled: 1 });
  });

  it('keep analytics separate', async () => {
    await db.insert(feedback).values({ visitId: theirs.visit.id, rating: 1 });
    const analytics = async (who: 'admin' | 'noor-admin'): Promise<Analytics> => (await (await signIn(who)).get('/api/admin/analytics').expect(200)).body.data;
    expect(await analytics('admin')).toMatchObject({ totalVisits: 0, pendingReports: 0, satisfaction: { count: 0 } });
    const hayat = await analytics('admin');
    expect([...hayat.visitStatuses, ...hayat.reportStatuses].every(({ count }) => count === 0)).toBe(true);
    expect(hayat.visitsByHour.every((n) => n === 0)).toBe(true);
    expect(await analytics('noor-admin')).toMatchObject({ totalVisits: 1, pendingReports: 1, satisfaction: { count: 1 } });
  });

  it('describe only the nurse\'s own hospital', async () => {
    const mine: HospitalInfo = (await nurse.get('/api/nurse/hospital').expect(200)).body.data;
    expect([mine.code, mine.rooms.map((r) => r.id), mine.waitingAreas.map((a) => a.id)]).toEqual(['hayat', HAYAT.rooms, [HAYAT.areaA, HAYAT.areaB]]);
    const other: HospitalInfo = (await noorNurse.get('/api/nurse/hospital').expect(200)).body.data;
    expect([other.code, other.floorPlan, other.rooms.map((r) => r.name.en)]).toEqual(['noor', 'noor', ['Examination Room A', 'Examination Room B', 'Examination Room C']]);
  });
});

describe('rooms and waiting areas', () => {
  it('must belong to the nurse\'s hospital and be in use', async () => {
    const { visit } = await newVisit(nurse);
    const call = (room: number) => nurse.post(`/api/nurse/visits/${visit.id}/call`).send({ room });
    const move = (body: object) => nurse.patch(`/api/nurse/visits/${visit.id}/location`).send(body);
    await call(NOOR.rooms[0]!).expect(404);
    await move({ assignedRoom: NOOR.rooms[0] }).expect(404);
    await move({ waitingArea: NOOR.area }).expect(404);
    await nurse.post('/api/nurse/visits').send({ reason: REASON, waitingArea: NOOR.area }).expect(404);

    await db.update(rooms).set({ active: false }).where(eq(rooms.id, 2));
    await db.update(waitingAreas).set({ active: false }).where(eq(waitingAreas.id, HAYAT.areaB));
    for (const request of [call(2), move({ assignedRoom: 2 }), move({ waitingArea: HAYAT.areaB }), nurse.post('/api/nurse/visits').send({ reason: REASON, waitingArea: HAYAT.areaB })]) {
      expect((await request.expect(409)).body.error.code).toBe('PLACE_INACTIVE');
    }
    expect((await nurse.get(`/api/nurse/visits/${visit.id}`)).body.data).toMatchObject({ status: 'waiting', assignedRoom: null, waitingArea: null });
    // A refused visit uses up no number.
    expect((await newVisit(nurse)).visit.publicVisitNumber).toBe('ER-102');
  });

  it('cannot be mixed between hospitals even by a mistake in the code', async () => {
    await expect(db.update(visits).set({ roomId: HAYAT.rooms[0] }).where(eq(visits.id, theirs.visit.id))).rejects.toThrow();
  });
});

describe('visit numbers', () => {
  it('count separately in each hospital, also when many visits are created at once', async () => {
    const made = await Promise.all(Array.from({ length: 24 }, (_, i) => newVisit(i % 2 ? nurse : noorNurse)));
    const numbers = (odd: number) => made.filter((_, i) => i % 2 === odd).map((m) => m.visit.publicVisitNumber).sort();
    const range = (from: number) => Array.from({ length: 12 }, (_, i) => `ER-${from + i}`);
    expect(numbers(1)).toEqual(range(101));
    expect(numbers(0)).toEqual(range(102));
  });
});

describe('patients', () => {
  it('open the hospital of their own code, whatever they send', async () => {
    const info: HospitalInfo = (await theirPatient.get(`/api/patient/hospital?hospitalId=${HAYAT.id}&code=hayat`).expect(200)).body.data;
    expect(info).toMatchObject({ code: 'noor', name: { en: 'Al Noor Demo Hospital' }, floorPlan: 'noor' });
    const mine = await openPortal((await newVisit(nurse)).token);
    expect((await mine.get('/api/patient/hospital').expect(200)).body.data.code).toBe('hayat');
    await client().get('/api/patient/hospital').expect(401);
    await nurse.get('/api/patient/hospital').expect(401);
  });

  it('cannot reach a visit with the same number in the other hospital', async () => {
    const mine = await newVisit(nurse);
    expect(mine.visit.publicVisitNumber).toBe(theirs.visit.publicVisitNumber);
    const patient = await openPortal(mine.token);
    await noorNurse.post(`/api/nurse/visits/${theirs.visit.id}/call`).send({ room: NOOR.rooms[2] }).expect(200);
    expect((await patient.get('/api/patient/visit')).body.data).toMatchObject({ status: 'waiting', assignedRoom: null });
    for (const path of ['alerts', 'notifications']) expect((await patient.get(`/api/patient/${path}`)).body.data).toEqual([]);
    const [call] = (await theirPatient.get('/api/patient/notifications')).body.data;
    expect(call.messageEn).toBe('Please proceed to Examination Room C.');
    await patient.patch(`/api/patient/notifications/${call.id}/read`).expect(404);
    await patient.patch('/api/patient/notifications/read').send({ upToId: call.id }).expect(200);
    expect((await theirPatient.get('/api/patient/notifications')).body.data[0].readAt).toBeNull();
    expect((await patient.get('/api/patient/journey')).body.data.find((s: { status: string }) => s.status === 'called').state).toBe('upcoming');
  });
});

describe('public displays', () => {
  const display = async (path: string): Promise<PublicCalls> => (await client().get(`/api/public/calls${path}`).expect(200)).body.data;
  it('show only their own hospital, and /display stays with the first one', async () => {
    await noorNurse.post(`/api/nurse/visits/${theirs.visit.id}/call`).send({ room: NOOR.rooms[1] }).expect(200);
    expect(await display('')).toMatchObject({ hospital: { en: 'Al Hayat Demo Hospital' }, current: null, recent: [] });
    expect(await display('/hayat')).toMatchObject({ current: null, recent: [] });
    expect(await display('/noor')).toMatchObject({ hospital: { en: 'Al Noor Demo Hospital' }, current: { publicVisitNumber: 'ER-101', room: { en: 'Examination Room B' } } });
    expect(await display('/NOOR')).toMatchObject({ hospital: { en: 'Al Noor Demo Hospital' } });
  });

  it('answer 404 for an unknown code, never another hospital\'s calls', async () => {
    for (const code of ['nowhere', '1', 'hayat%20', '%25', "' or 1=1"]) {
      const res = await client().get(`/api/public/calls/${encodeURI(code)}`).expect(404);
      expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: expect.any(String) } });
    }
  });
});

describe('demo reset', () => {
  it('restores only the administrator\'s own hospital', async () => {
    await db.update(rooms).set({ nameAr: 'غرفة الجبس', nameEn: 'Cast Room', active: false }).where(eq(rooms.id, 1));
    await db.update(rooms).set({ nameEn: 'Kept Name' }).where(eq(rooms.id, NOOR.rooms[0]!));
    const [added] = await db.insert(rooms).values({ hospitalId: HAYAT.id, nameAr: 'غرفة 4', nameEn: 'Room 4' }).returning();
    await newVisit(nurse);
    await (await signIn('admin')).post('/api/admin/demo-reset').send({ hospitalId: NOOR.id }).expect(200);

    const after = await db.select().from(rooms).orderBy(rooms.id);
    expect(after.find((r) => r.id === 1)).toMatchObject({ nameEn: 'Examination Room 1', active: true });
    expect(after.find((r) => r.id === added!.id)).toMatchObject({ nameEn: 'Room 4', active: false });
    expect(after.find((r) => r.id === NOOR.rooms[0])).toMatchObject({ nameEn: 'Kept Name' });
    expect((await newVisit(nurse)).visit.publicVisitNumber).toBe('ER-107');
    // Al Noor: same visit, same open phone, same report.
    expect((await theirPatient.get('/api/patient/visit').expect(200)).body.data.publicVisitNumber).toBe('ER-101');
    expect((await noorNurse.get('/api/nurse/visits?status=all')).body.data.visits.map((v: StaffVisit) => v.id)).toEqual([theirs.visit.id]);
    expect((await newVisit(noorNurse)).visit.publicVisitNumber).toBe('ER-102');
  });

  it('gives the second hospital its own fictional data', async () => {
    const mine = await newVisit(nurse);
    const noorAdmin = await signIn('noor-admin');
    await noorAdmin.post('/api/admin/demo-reset').expect(200);
    expect((await noorAdmin.get('/api/admin/analytics')).body.data.totalVisits).toBe(38);
    expect((await noorNurse.get('/api/nurse/visits')).body.data.visits.map((v: StaffVisit) => v.publicVisitNumber).sort()).toEqual(['ER-102', 'ER-103']);
    await nurse.get(`/api/nurse/visits/${mine.visit.id}`).expect(200);
  });
});

describe('adding the demo hospitals to a database in use', () => {
  it('changes nothing that is already there', async () => {
    const accounts = async () => (await db.select().from(users)).filter((u) => ['nurse', 'admin', 'noor-nurse'].includes(u.username));
    const before = [await everything(), JSON.stringify(await accounts())];
    expect(await addDemoHospitals()).toEqual(['super administrator']);
    expect(await addDemoHospitals()).toEqual([]);
    expect([await everything(), JSON.stringify(await accounts())]).toEqual(before);
  });
});

describe('inactive hospital', () => {
  it('refuses new visits, and lets open ones continue', async () => {
    await db.update(hospitals).set({ status: 'inactive' }).where(eq(hospitals.id, NOOR.id));
    expect((await noorNurse.post('/api/nurse/visits').send({ reason: REASON }).expect(409)).body.error.code).toBe('HOSPITAL_INACTIVE');
    await noorNurse.post(`/api/nurse/visits/${theirs.visit.id}/call`).send({ room: NOOR.rooms[0] }).expect(200);
    expect((await theirPatient.get('/api/patient/visit').expect(200)).body.data.status).toBe('called');
    await noorNurse.patch(`/api/nurse/alerts/${theirReport}/acknowledge`).expect(200);
    await newVisit(nurse);
  });
});
