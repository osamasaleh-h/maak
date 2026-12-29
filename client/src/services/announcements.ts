import type { PublicCall, PublicCalls } from '../../../shared/types.ts';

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
