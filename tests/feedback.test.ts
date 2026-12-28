import { beforeEach, describe, expect, it } from 'vitest';
import { feedback } from '../shared/schema.ts';
import type { VisitAccess } from '../shared/types.ts';
import { db } from '../server/database/db.ts';
import { client, newVisit, openPortal, resetDatabase, signIn, type Client } from './helpers.ts';

let nurse: Client;
let patient: Client;
let created: VisitAccess & { token: string };
beforeEach(async () => {
  await resetDatabase();
  nurse = await signIn('nurse');
  created = await newVisit(nurse);
  patient = await openPortal(created.token);
});
const complete = () => nurse.post(`/api/nurse/visits/${created.visit.id}/complete`).expect(200);
const rate = (body: object) => patient.post('/api/patient/feedback').send(body);
const given = async () => (await patient.get('/api/patient/visit').expect(200)).body.data.feedbackGiven;

describe('patient feedback', () => {
  it('stores one rating after the visit is completed', async () => {
    await complete();
    expect(await given()).toBe(false);
    await rate({ rating: 4, category: 'clarity' }).expect(201);
    expect(await given()).toBe(true);
    expect(await db.select().from(feedback)).toMatchObject([{ visitId: created.visit.id, rating: 4, category: 'clarity' }]);
  });

  it('accepts a rating without a category', async () => {
    await complete();
    await rate({ rating: 1 }).expect(201);
    expect(await db.select().from(feedback)).toMatchObject([{ rating: 1, category: null }]);
  });

  it('rejects a second rating, also when both arrive together', async () => {
    await complete();
    const both = await Promise.all([rate({ rating: 5 }), rate({ rating: 1 })]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await rate({ rating: 2 }).expect(409)).body.error.code).toBe('FEEDBACK_EXISTS');
    expect(await db.select().from(feedback)).toHaveLength(1);
  });

  it('is closed until the visit is completed', async () => {
    expect((await rate({ rating: 5 }).expect(409)).body.error.code).toBe('VISIT_NOT_COMPLETED');
    expect(await db.select().from(feedback)).toEqual([]);
  });

  it('rejects invalid ratings, unknown categories and free text', async () => {
    await complete();
    const invalid = [{}, { rating: 0 }, { rating: 6 }, { rating: 3.5 }, { rating: '5' }, { rating: 5, category: 'doctor' }, { rating: 5, comment: 'text' }, { rating: 5, visitId: 1 }];
    for (const body of invalid) expect((await rate(body).expect(400)).body.error.code).toBe('VALIDATION');
    expect(await db.select().from(feedback)).toEqual([]);
  });

  it('needs a patient session, which staff do not have', async () => {
    await complete();
    for (const agent of [client(), nurse, await signIn('admin')]) await agent.post('/api/patient/feedback').send({ rating: 5 }).expect(401);
  });

  it('is not shown to staff in the visit history', async () => {
    await complete();
    await rate({ rating: 2 }).expect(201);
    const history = (await nurse.get(`/api/nurse/visits/${created.visit.id}/history`).expect(200)).body.data;
    expect(JSON.stringify(history)).not.toContain('feedback');
  });
});
