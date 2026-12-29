import { beforeEach, describe, expect, it } from 'vitest';
import type { StaffAlert } from '../shared/types.ts';
import { alarmSamples } from '../client/src/services/alarm-sound.ts';
import { alarmQueue, shouldSound } from '../client/src/services/report-alarm.ts';
import { ageReports, newVisit, openPortal, REASON, resetDatabase, signIn, type Client } from './helpers.ts';

const report = (id: number, minute = id, status: StaffAlert['status'] = 'submitted') => ({ id, status, submittedAt: new Date(Date.UTC(2026, 0, 1, 12, minute)).toISOString() });
const none = new Set<number>();
const ids = (queue: { id: number }[]) => queue.map((a) => a.id);

describe('report alert queue', () => {
  it('shows unacknowledged reports oldest first, also those from before the page opened', () => {
    expect(ids(alarmQueue([report(3, 9), report(1, 5), report(2, 1)], none))).toEqual([2, 1, 3]);
    expect(ids(alarmQueue([report(1), report(2, 2, 'acknowledged'), report(3, 3, 'under_review'), report(4, 4, 'reviewed')], none))).toEqual([1]);
    expect(alarmQueue([], none)).toEqual([]);
  });

  it('never repeats a report acknowledged here, even when an older answer arrives late', () => {
    expect(ids(alarmQueue([report(1), report(2)], new Set([1])))).toEqual([2]);
  });
});

describe('report alert sound', () => {
  it('stays muted for the reports that were waiting, and sounds for a newer one', () => {
    const waiting = alarmQueue([report(1), report(2)], none);
    expect(shouldSound(waiting, none)).toBe(true);
    const muted = new Set(ids(waiting));
    expect(shouldSound(waiting, muted)).toBe(false);
    // Muting is not acknowledging: both are still shown.
    expect(waiting).toHaveLength(2);
    const later = alarmQueue([report(1), report(2), report(3)], none);
    expect(shouldSound(later, muted)).toBe(true);
    expect(ids(later)[0]).toBe(1);
  });

  it('is silent when nothing waits', () => expect(shouldSound([], none)).toBe(false));

  it('is much louder than the chime, without distorting', () => {
    const rate = 48_000;
    const rms = (samples: ArrayLike<number>) => Math.sqrt(Array.from(samples).reduce((sum, v) => sum + v * v, 0) / samples.length);
    const alarm = alarmSamples(rate);
    // The chime is a pure tone that peaks at 0.25.
    const chime = Array.from({ length: rate }, (_, n) => 0.25 * Math.sin((2 * Math.PI * 660 * n) / rate));
    expect(rms(alarm.subarray(0, 0.15 * rate))).toBeGreaterThan(3 * rms(chime));
    expect(Math.max(...Array.from(alarm, Math.abs))).toBeLessThanOrEqual(1);
  });
});

describe('report alert with the server', () => {
  let nurse: Client;
  beforeEach(async () => {
    await resetDatabase();
    nurse = await signIn('nurse');
  });
  const queueOf = async (who: Client) => alarmQueue((await who.get('/api/nurse/alerts').expect(200)).body.data as StaffAlert[], none);
  const send = (patient: Client) => patient.post('/api/patient/alerts').send({ clientRequestId: crypto.randomUUID() }).expect(201);

  it('disappears for everyone once a colleague acknowledges it, and leaves priority and stage alone', async () => {
    const colleague = await signIn('nurse');
    const first = await newVisit(nurse, { priority: 4 });
    const second = await newVisit(nurse);
    await send(await openPortal(first.token));
    await send(await openPortal(second.token));

    const before = await queueOf(nurse);
    expect(before.map((a) => a.visitId)).toEqual([first.visit.id, second.visit.id]);
    expect(before[0]).toMatchObject({ publicVisitNumber: 'ER-101', reason: REASON });
    expect(before[0]!.unacknowledgedSeconds).toBeGreaterThanOrEqual(0);

    await colleague.patch(`/api/nurse/alerts/${before[0]!.id}/acknowledge`).expect(200);
    expect(ids(await queueOf(nurse))).toEqual([before[1]!.id]);
    expect((await nurse.patch(`/api/nurse/alerts/${before[0]!.id}/acknowledge`).expect(409)).body.error.code).toBe('INVALID_TRANSITION');
    expect((await nurse.get(`/api/nurse/visits/${first.visit.id}`)).body.data).toMatchObject({ priority: 4, status: 'waiting' });
  });

  it('treats a second report from the same patient as new', async () => {
    const patient = await openPortal((await newVisit(nurse)).token);
    await send(patient);
    const muted = new Set(ids(await queueOf(nurse)));
    await ageReports();
    await send(patient);
    const queue = await queueOf(nurse);
    expect(queue).toHaveLength(2);
    expect(shouldSound(queue, muted)).toBe(true);
  });
});
