import { desc, eq, gt } from 'drizzle-orm';
import { callEvents, visits } from '../../shared/schema.ts';
import type { PublicCall, PublicCalls } from '../../shared/types.ts';
import { db } from '../database/db.ts';

const HISTORY_HOURS = 3;
const HISTORY_SIZE = 6;

/**
 * Feeds the waiting-room screen, which anyone can read.
 * Only the visit number, room and call time may ever be added to the result.
 */
export async function listPublicCalls(): Promise<PublicCalls> {
  const rows = await db
    .select({
      id: callEvents.id,
      visitId: callEvents.visitId,
      publicVisitNumber: callEvents.publicVisitNumber,
      room: callEvents.roomNumber,
      calledAt: callEvents.createdAt,
      status: visits.currentStatus,
    })
    .from(callEvents)
    .innerJoin(visits, eq(visits.id, callEvents.visitId))
    .where(gt(callEvents.createdAt, new Date(Date.now() - HISTORY_HOURS * 3_600_000)))
    .orderBy(desc(callEvents.id))
    .limit(100);

  // Calling someone again replaces their earlier entry.
  const latest = [...new Map(rows.toReversed().map((row) => [row.visitId, row])).values()].sort((a, b) => b.id - a.id);
  const toPublic = ({ id, publicVisitNumber, room, calledAt }: (typeof rows)[number]): PublicCall => ({
    id, publicVisitNumber, room, calledAt: calledAt.toISOString(),
  });
  // Once a patient has gone in, their number stops being the active call.
  const current = latest.find((row) => row.status === 'called');
  return {
    current: current ? toPublic(current) : null,
    recent: latest.filter((row) => row !== current).slice(0, HISTORY_SIZE).map(toPublic),
    serverTime: new Date().toISOString(),
  };
}
