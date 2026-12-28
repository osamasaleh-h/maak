import { eq } from 'drizzle-orm';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { sessions, users, visits } from '../shared/schema.ts';
import { createApp } from '../server/app.ts';
import { db } from '../server/database/db.ts';
import { client, newVisit, openPortal, PASSWORD, resetDatabase, signIn } from './helpers.ts';

beforeEach(resetDatabase);

describe('staff authentication', () => {
  it('signs in with a protected cookie and stores no usable secrets', async () => {
    const res = await client().post('/api/auth/login').send({ username: 'nurse', password: PASSWORD }).expect(200);
    expect(res.body.data).toEqual({ id: expect.any(Number), username: 'nurse', role: 'nurse', hospital: { code: 'hayat', name: { ar: 'مستشفى الحياة التجريبي', en: 'Al Hayat Demo Hospital' } } });
    const cookie = res.headers['set-cookie']![0]!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    const [session] = await db.select().from(sessions);
    expect(cookie).not.toContain(session!.id);
    const [user] = await db.select().from(users).where(eq(users.username, 'nurse'));
    expect(user!.passwordHash).not.toContain(PASSWORD);
  });

  it('gives the same answer for a wrong password and an unknown user', async () => {
    const wrong = await client().post('/api/auth/login').send({ username: 'nurse', password: 'nope' }).expect(401);
    const unknown = await client().post('/api/auth/login').send({ username: 'ghost', password: 'nope' }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('ends the session on logout and on expiry', async () => {
    const nurse = await signIn('nurse');
    await nurse.get('/api/auth/me').expect(200);
    await db.update(sessions).set({ expiry: new Date(Date.now() - 1000) });
    await nurse.get('/api/auth/me').expect(401);

    const other = await signIn('nurse');
    await other.post('/api/auth/logout').expect(200);
    await other.get('/api/nurse/visits').expect(401);
  });

  it('limits repeated failed sign-ins', async () => {
    const app = createApp();
    for (let i = 0; i < 10; i++) await client(app).post('/api/auth/login').send({ username: 'nurse', password: 'x' }).expect(401);
    const res = await client(app).post('/api/auth/login').send({ username: 'nurse', password: PASSWORD }).expect(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('authorization', () => {
  it('rejects anonymous requests to every private area', async () => {
    const anonymous = client();
    for (const path of ['/api/nurse/visits', '/api/nurse/alerts', '/api/patient/visit', '/api/patient/alerts']) {
      await anonymous.get(path).expect(401);
    }
    await anonymous.post('/api/nurse/visits').send({}).expect(401);
    await anonymous.post('/api/admin/demo-reset').expect(401);
  });

  it('keeps nurse and administrator permissions separate, ignoring client-supplied roles', async () => {
    const nurse = await signIn('nurse');
    const admin = await signIn('admin');
    await nurse.post('/api/admin/demo-reset').send({ role: 'admin' }).expect(403);
    await admin.get('/api/nurse/visits').expect(403);
  });

  it('does not let a patient session reach staff endpoints', async () => {
    const { token } = await newVisit(await signIn('nurse'));
    const patient = await openPortal(token);
    await patient.get('/api/nurse/visits').expect(401);
  });

  it('blocks cross-site requests', async () => {
    const app = createApp();
    const body = { username: 'nurse', password: PASSWORD };
    const noHeader = await request(app).post('/api/auth/login').send(body).expect(403);
    expect(noHeader.body.error.code).toBe('CSRF');
    await client(app).post('/api/auth/login').set('Origin', 'http://evil.example').send(body).expect(403);
  });

  it('lets an administrator restore the demo data', async () => {
    const admin = await signIn('admin');
    await admin.post('/api/admin/demo-reset').expect(200);
    const rows = await db.select({ number: visits.publicVisitNumber }).from(visits).orderBy(visits.id);
    expect(rows.slice(-6).map((r) => r.number)).toEqual(['ER-101', 'ER-102', 'ER-103', 'ER-104', 'ER-105', 'ER-106']);
    expect((await newVisit(await signIn('nurse'))).visit.publicVisitNumber).toBe('ER-107');
  });
});
