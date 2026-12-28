import { describe, expect, it } from 'vitest';
import type { PublicCalls } from '../shared/types.ts';
import { newReportIds, pendingAnnouncements } from '../client/src/services/announcements.ts';
import { pickVoice, speak, toSpoken } from '../client/src/services/speech.ts';

const NOW = Date.parse('2026-01-01T12:00:00Z');
const call = (id: number, secondsAgo = 1) => ({ id, publicVisitNumber: `ER-10${id}`, room: { ar: 'غرفة الفحص 1', en: 'Examination Room 1' }, calledAt: new Date(NOW - secondsAgo * 1000).toISOString() });
const data = (current: PublicCalls['current'], recent: PublicCalls['recent'] = []): PublicCalls => ({ hospital: { ar: 'مستشفى', en: 'Hospital' }, current, recent, serverTime: new Date(NOW).toISOString() });
const ids = (d: PublicCalls, lastId: number | null) => pendingAnnouncements(d, lastId).calls.map((c) => c.id);

describe('announcements', () => {
  it('stays silent for calls made before the screen opened', () => {
    expect(pendingAnnouncements(data(call(5), [call(4)]), null)).toEqual({ calls: [], lastId: 5 });
  });
  it('announces a new call once, however often the same data arrives', () => {
    const next = pendingAnnouncements(data(call(6), [call(5)]), 5);
    expect(next.calls.map((c) => c.id)).toEqual([6]);
    expect(ids(data(call(6), [call(5)]), next.lastId)).toEqual([]);
  });
  it('announces several new calls in the order they were made', () => {
    expect(ids(data(call(8), [call(7), call(6), call(5)]), 5)).toEqual([6, 7, 8]);
  });
  it('skips calls that are no longer fresh', () => {
    expect(ids(data(call(7), [call(6, 300)]), 5)).toEqual([7]);
  });
  it('continues after a demo reset restarts the ids', () => {
    const reset = pendingAnnouncements(data(call(1)), 40);
    expect(reset).toEqual({ calls: [], lastId: 1 });
    expect(ids(data(call(2), [call(1)]), reset.lastId)).toEqual([2]);
  });
});

describe('nurse report chime', () => {
  const report = (id: number, status: 'submitted' | 'acknowledged' = 'submitted') => ({ id, status });
  it('stays silent for reports present on first load, then chimes once per new report', () => {
    const first = newReportIds([report(1), report(2)], null);
    expect(first).toEqual({ ids: [], lastId: 2 });
    const second = newReportIds([report(1), report(2), report(3)], first.lastId);
    expect(second.ids).toEqual([3]);
    expect(newReportIds([report(1), report(2), report(3)], second.lastId).ids).toEqual([]);
  });
  it('chimes after an empty first load, and ignores reports a colleague already acknowledged', () => {
    expect(newReportIds([report(1)], newReportIds([], null).lastId).ids).toEqual([1]);
    expect(newReportIds([report(4, 'acknowledged')], 3).ids).toEqual([]);
  });
  it('continues after a demo reset', () => {
    const reset = newReportIds([report(1), report(2)], 9);
    expect(reset).toEqual({ ids: [], lastId: 2 });
    expect(newReportIds([report(3)], reset.lastId).ids).toEqual([3]);
  });
});

describe('speech', () => {
  const voice = (lang: string, localService = true) => ({ lang, localService, name: lang });
  it('matches voices by language and prefers those on the device', () => {
    expect(pickVoice([voice('en-US'), voice('ar-SA', false), voice('ar_EG')], 'ar')?.lang).toBe('ar_EG');
    expect(pickVoice([voice('en-US')], 'ar')).toBeUndefined();
  });
  it('spells visit numbers and areas for each language', () => {
    expect(toSpoken('ER-107', 'en')).toBe('E R 107');
    expect(toSpoken('ER-107 منطقة الانتظار A', 'ar')).toBe('إي آر 107 منطقة الانتظار إيه');
  });
  it('reports a missing speech feature instead of failing', async () => {
    expect(await speak({ text: 'test', lang: 'ar' })).toBe('unsupported');
  });
});
