import { and, desc, eq, gt } from 'drizzle-orm';
import { callEvents, hospitals, rooms, visits } from '../../shared/schema.ts';
import type { PublicCall, PublicCalls } from '../../shared/types.ts';
import { db } from '../database/db.ts';
import { notFound } from '../utils/errors.ts';
import { toPlace } from './hospitals.service.ts';

const HISTORY_HOURS = 3;
const HISTORY_SIZE = 6;

/**
 * Feeds the waiting-room screen, which anyone can read.
 * Only the hospital's name, the visit number, room and call time may ever be added to the result.
 */
export async function listPublicCalls(code: string): Promise<PublicCalls> {
  const [hospital] = await db.select().from(hospitals).where(eq(hospitals.code, code));
  // Never falls back to another hospital's calls.
  if (!hospital) throw notFound('Hospital');
  const rows = await db
    .select({
      id: callEvents.id,
      visitId: callEvents.visitId,
      publicVisitNumber: callEvents.publicVisitNumber,
      nameThen: { ar: callEvents.roomNameAr, en: callEvents.roomNameEn },
      roomNow: rooms,
      calledAt: callEvents.createdAt,
      status: visits.currentStatus,
    })
    .from(callEvents)
    .innerJoin(visits, eq(visits.id, callEvents.visitId))
    .leftJoin(rooms, eq(rooms.id, visits.roomId))
    .where(and(eq(visits.hospitalId, hospital.id), gt(callEvents.createdAt, new Date(Date.now() - HISTORY_HOURS * 3_600_000))))
    .orderBy(desc(callEvents.id))
    .limit(100);

  // Calling someone again replaces their earlier entry.
  const latest = [...new Map(rows.toReversed().map((row) => [row.visitId, row])).values()].sort((a, b) => b.id - a.id);
  const toPublic = ({ id, publicVisitNumber, nameThen, roomNow, status, calledAt }: (typeof rows)[number]): PublicCall => ({
    id, publicVisitNumber, calledAt: calledAt.toISOString(),
    // While a call is active it shows the room's current name, like the patient's phone. Finished calls keep the old one.
    room: (status === 'called' && toPlace(roomNow)?.name) || nameThen,
  });
  // Once a patient has gone in, their number stops being the active call.
  const current = latest.find((row) => row.status === 'called');
  return {
    hospital: { ar: hospital.nameAr, en: hospital.nameEn },
    current: current ? toPublic(current) : null,
    recent: latest.filter((row) => row !== current).slice(0, HISTORY_SIZE).map(toPublic),
    serverTime: new Date().toISOString(),
  };
}
