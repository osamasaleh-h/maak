import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { rooms } from '../shared/schema.ts';
import type { HospitalInfo, PublicCalls } from '../shared/types.ts';
import { db } from '../server/database/db.ts';
import { client, HAYAT, newVisit, NOOR, openPortal, resetDatabase, signIn, type Client } from './helpers.ts';

let nurse: Client;
let admin: Client;
beforeEach(async () => {
  await resetDatabase();
  [nurse, admin] = await Promise.all([signIn('nurse'), signIn('admin')]);
});
const PLASTER = { nameAr: 'غرفة الجبيرة', nameEn: 'Plaster Room' };
const plaster = { ar: PLASTER.nameAr, en: PLASTER.nameEn };
const rename = (id: number, body: object = PLASTER) => admin.patch(`/api/admin/settings/rooms/${id}`).send(body);
const call = (visit: number, room: number) => nurse.post(`/api/nurse/visits/${visit}/call`).send({ room });
const display = async (code = 'hayat'): Promise<PublicCalls> => (await client().get(`/api/public/calls/${code}`).expect(200)).body.data;
const noorSettings = async (): Promise<HospitalInfo> => (await (await signIn('noor-admin')).get('/api/admin/settings').expect(200)).body.data;

describe('renaming', () => {
  it('reaches the nurse, patient, map data and display at once, keeps history, and leaves the other hospital alone', async () => {
    const noorBefore = await noorSettings();
    const first = await newVisit(nurse);
    await call(first.visit.id, 1).expect(200);
    await nurse.patch(`/api/nurse/visits/${first.visit.id}/status`).send({ status: 'in_examination' }).expect(200);
    const { visit, token } = await newVisit(nurse, { waitingArea: HAYAT.areaA });
    const patient = await openPortal(token);
    await call(visit.id, 1).expect(200);
    await rename(1).expect(200);
    await admin.patch(`/api/admin/settings/waiting-areas/${HAYAT.areaA}`).send({ nameAr: 'صالة العائلات', nameEn: 'Family Hall' }).expect(200);

    // The active call, everywhere.
    expect((await patient.get('/api/patient/visit')).body.data).toMatchObject({ assignedRoom: { id: 1, mapKey: 'room-1', name: plaster }, waitingArea: { name: { en: 'Family Hall' } } });
    expect((await nurse.get(`/api/nurse/visits/${visit.id}`)).body.data.assignedRoom.name).toEqual(plaster);
    for (const path of ['/api/patient/hospital', '/api/nurse/hospital']) {
      const info: HospitalInfo = (await (path.includes('patient') ? patient : nurse).get(path)).body.data;
      expect(info.rooms[0]).toEqual({ id: 1, mapKey: 'room-1', name: plaster, active: true });
    }
    const shown = await display();
    expect(shown.current).toMatchObject({ publicVisitNumber: 'ER-102', room: plaster });
    // What already happened keeps the old name.
    expect(shown.recent[0]).toMatchObject({ publicVisitNumber: 'ER-101', room: { en: 'Examination Room 1' } });
    expect((await patient.get('/api/patient/notifications')).body.data[0].messageEn).toBe('Please proceed to examination room 1.');
    expect((await nurse.get(`/api/nurse/visits/${visit.id}/history`)).body.data[0].details).toMatchObject({ roomEn: 'Examination Room 1' });
    // The next call uses the new name.
    await call(visit.id, 2).expect(200);
    await call(visit.id, 1).expect(200);
    expect((await patient.get('/api/patient/notifications')).body.data[0]).toMatchObject({ messageAr: 'يرجى التوجه إلى غرفة الجبيرة.', messageEn: 'Please proceed to Plaster Room.' });
    expect(await noorSettings()).toEqual(noorBefore);
  });

  it('refuses a name another open place has, in either language, also when two administrators save together', async () => {
    for (const body of [{ nameEn: 'examination room 2' }, { nameAr: 'غرفة الفحص  2' }]) expect((await rename(1, body).expect(409)).body.error.code).toBe('NAME_TAKEN');
    await rename(1, { nameEn: 'Examination Room 1' }).expect(200);
    const both = await Promise.all([rename(1), rename(2)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    // The same name in another hospital is no problem.
    await (await signIn('noor-admin')).patch(`/api/admin/settings/rooms/${NOOR.rooms[0]}`).send(PLASTER).expect(200);
  });
});

describe('adding a room', () => {
  it('works for calling straight away, without a place on the map', async () => {
    const info: HospitalInfo = (await admin.post('/api/admin/settings/rooms').send({ nameAr: ' غرفة  الفحص 4 ', nameEn: 'Examination Room 4' }).expect(201)).body.data;
    const added = info.rooms.at(-1)!;
    expect(added).toMatchObject({ mapKey: null, active: true, name: { ar: 'غرفة الفحص 4', en: 'Examination Room 4' } });
    const { visit, token } = await newVisit(nurse);
    const patient = await openPortal(token);
    expect((await call(visit.id, added.id).expect(200)).body.data).toMatchObject({ status: 'called', assignedRoom: { id: added.id, name: added.name } });
    expect((await patient.get('/api/patient/visit')).body.data.assignedRoom).toEqual({ id: added.id, mapKey: null, name: added.name });
    expect((await patient.get('/api/patient/notifications')).body.data[0].messageAr).toBe('يرجى التوجه إلى غرفة الفحص رقم 4.');
    expect((await display()).current).toMatchObject({ room: added.name });
    // Not for the other hospital.
    const noorNurse = await signIn('noor-nurse');
    const other = await newVisit(noorNurse);
    await noorNurse.post(`/api/nurse/visits/${other.visit.id}/call`).send({ room: added.id }).expect(404);
  });
});

describe('closing a place', () => {
  it('is refused while an open visit uses it, and possible once that visit is completed', async () => {
    const { visit } = await newVisit(nurse, { waitingArea: HAYAT.areaA });
    await call(visit.id, 1).expect(200);
    const area = () => admin.patch(`/api/admin/settings/waiting-areas/${HAYAT.areaA}`).send({ active: false });
    for (const request of [rename(1, { active: false }), area()]) expect((await request.expect(409)).body.error.code).toBe('PLACE_IN_USE');
    // Renaming it meanwhile is fine.
    await rename(1).expect(200);
    await nurse.post(`/api/nurse/visits/${visit.id}/complete`).expect(200);
    await rename(1, { active: false }).expect(200);
    await area().expect(200);
    const second = await newVisit(nurse);
    expect((await call(second.visit.id, 1).expect(409)).body.error.code).toBe('PLACE_INACTIVE');
    await rename(1, { active: true }).expect(200);
    await call(second.visit.id, 1).expect(200);
  });

  it('never leaves a patient called to a closed room, even at the same moment', async () => {
    for (let i = 0; i < 6; i++) {
      const { visit } = await newVisit(nurse);
      const [closed, called] = await Promise.all([rename(1, { active: false }), call(visit.id, 1)]);
      expect([closed.status, called.status].sort()).toEqual([200, 409]);
      await nurse.post(`/api/nurse/visits/${visit.id}/complete`).expect(200);
      await rename(1, { active: true }).expect(200);
    }
  });

  it('does not let a closed place take back a name that is now used', async () => {
    await rename(1, { active: false }).expect(200);
    await rename(2, { nameAr: 'غرفة الفحص 1', nameEn: 'Examination Room 1' }).expect(200);
    expect((await rename(1, { active: true }).expect(409)).body.error.code).toBe('NAME_TAKEN');
  });
});

describe('contact text', () => {
  it('reaches only the patients of that hospital', async () => {
    const body = { contactAr: 'اضغط الجرس الأزرق بجانب الباب.', contactEn: 'Press the blue bell beside the door.' };
    await admin.patch('/api/admin/settings/contact').send(body).expect(200);
    const patient = await openPortal((await newVisit(nurse)).token);
    expect((await patient.get('/api/patient/hospital')).body.data.contact).toEqual({ ar: body.contactAr, en: body.contactEn });
    expect((await noorSettings()).contact.en).toContain('nearest staff member');
  });
});

describe('settings access', () => {
  const requests: ['get' | 'post' | 'patch', string, object][] = [
    ['get', '/settings', {}], ['patch', '/settings/contact', { contactAr: 'نص تواصل', contactEn: 'Contact text' }],
    ['post', '/settings/rooms', PLASTER], ['patch', '/settings/rooms/1', PLASTER],
    ['post', '/settings/waiting-areas', PLASTER], ['patch', '/settings/waiting-areas/1', PLASTER],
  ];
  it.each(requests)('%s %s is for administrators only', async (method, path, body) => {
    const patient = await openPortal((await newVisit(nurse)).token);
    for (const [who, status] of [[client(), 401], [patient, 401], [nurse, 403], [await signIn('super'), 403]] as const) await who[method](`/api/admin${path}`).send(body).expect(status);
    await admin[method](`/api/admin${path}`).send(body).expect(method === 'post' ? 201 : 200);
  });

  it('answers 404 for another hospital\'s places and changes nothing', async () => {
    const before = await db.select().from(rooms).where(eq(rooms.hospitalId, NOOR.id)).orderBy(rooms.id);
    for (const body of [PLASTER, { active: false }]) {
      const theirs = await rename(NOOR.rooms[0]!, body).expect(404);
      expect(theirs.body).toEqual((await rename(9999, body).expect(404)).body);
      await admin.patch(`/api/admin/settings/waiting-areas/${NOOR.area}`).send(body).expect(404);
    }
    // A hospital sent by the client is ignored.
    await admin.post('/api/admin/settings/rooms').send({ ...PLASTER, hospitalId: NOOR.id }).expect(201);
    expect(await db.select().from(rooms).where(eq(rooms.hospitalId, NOOR.id)).orderBy(rooms.id)).toEqual(before);
  });

  it('refuses unusable input', async () => {
    for (const body of [{}, { nameAr: 'غرفة' }, { nameAr: ' ', nameEn: 'Room' }, { nameAr: 'x'.repeat(41), nameEn: 'Room' }, { nameAr: 'غرفة {room}', nameEn: 'Room' }, { nameAr: 'غرفة', nameEn: '<b>Room</b>' }]) {
      await admin.post('/api/admin/settings/rooms').send(body).expect(400);
    }
    for (const body of [{}, { active: 'no' }, { nameAr: '' }]) await rename(1, body).expect(400);
    await admin.patch('/api/admin/settings/rooms/abc').send(PLASTER).expect(400);
    for (const body of [{}, { contactAr: 'نص تواصل' }, { contactAr: 'نص', contactEn: 'x'.repeat(301) }]) await admin.patch('/api/admin/settings/contact').send(body).expect(400);
  });
});
