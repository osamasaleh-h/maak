import type { PublicCall, PublicCalls, StaffAlert } from '../../../shared/types.ts';

/** Calls older than this are not read aloud, for example after the screen was disconnected. */
const FRESH_MS = 60_000;

/**
 * Works out which calls still need announcing. Every call has a rising id, so refreshing
 * the same data never repeats an announcement. `lastId` is null on the first load.
 */
export function pendingAnnouncements(data: PublicCalls, lastId: number | null): { calls: PublicCall[]; lastId: number } {
  const all = [...(data.current ? [data.current] : []), ...data.recent];
  const newest = Math.max(0, ...all.map((c) => c.id));
  // First load, or ids started again after a demo reset: catch up silently.
  if (lastId === null || newest < lastId) return { calls: [], lastId: newest };
  const now = Date.parse(data.serverTime);
  const calls = all.filter((c) => c.id > lastId && now - Date.parse(c.calledAt) < FRESH_MS).sort((a, b) => a.id - b.id);
  return { calls, lastId: newest };
}

/**
 * Reports the nurse has not been chimed for yet. Works like calls: ids only rise, the first
 * load is silent, and lower ids mean the demo was reset.
 */
export function newReportIds(alerts: Pick<StaffAlert, 'id' | 'status'>[], lastId: number | null): { ids: number[]; lastId: number } {
  const newest = Math.max(0, ...alerts.map((a) => a.id));
  if (lastId === null || newest < lastId) return { ids: [], lastId: newest };
  return { ids: alerts.filter((a) => a.id > lastId && a.status === 'submitted').map((a) => a.id), lastId: newest };
}
