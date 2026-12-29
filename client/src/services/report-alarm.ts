import type { StaffAlert } from '../../../shared/types.ts';

/**
 * Reports nobody has acknowledged, oldest first. `handled` holds the ones acknowledged on this page, so an
 * answer that was already on its way cannot bring one back. A colleague's acknowledgment arrives in `alerts`.
 */
export function alarmQueue<R extends Pick<StaffAlert, 'id' | 'status' | 'submittedAt'>>(alerts: readonly R[], handled: ReadonlySet<number>): R[] {
  return alerts
    .filter((a) => a.status === 'submitted' && !handled.has(a.id))
    .sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt) || a.id - b.id);
}

/** Muting covers the reports waiting at that moment. One that arrives later sounds again. */
export const shouldSound = (queue: readonly Pick<StaffAlert, 'id'>[], muted: ReadonlySet<number>) => queue.some((a) => !muted.has(a.id));
