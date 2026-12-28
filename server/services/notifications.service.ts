import { and, desc, eq, isNull, lte, sql } from 'drizzle-orm';
import type { NotificationType, WaitingArea } from '../../shared/constants.ts';
import { notifications } from '../../shared/schema.ts';
import type { PatientNotification } from '../../shared/types.ts';
import { db, type Tx } from '../database/db.ts';
import { notFound } from '../utils/errors.ts';

type Message = { messageAr: string; messageEn: string };
export const messages = {
  called: (room: number): Message => ({
    messageAr: `يرجى التوجه إلى غرفة الفحص رقم ${room}.`,
    messageEn: `Please proceed to examination room ${room}.`,
  }),
  areaChanged: (area: WaitingArea): Message => ({
    messageAr: `تم تغيير مكان انتظارك إلى منطقة الانتظار ${area}.`,
    messageEn: `Your waiting place is now Waiting Area ${area}.`,
  }),
  reportAcknowledged: (): Message => ({
    messageAr: 'أكّد الطاقم استلام بلاغك. هذا التأكيد ليس تقييمًا طبيًا.',
    messageEn: 'Staff confirmed they received your report. This is not a medical assessment.',
  }),
  reportReviewed: (): Message => ({
    messageAr: 'سجّل أحد أفراد الطاقم أن بلاغك تمت مراجعته.',
    messageEn: 'A staff member marked your report as reviewed.',
  }),
};

export async function notify(tx: Tx, visitId: number, notificationType: NotificationType, message: Message) {
  await tx.insert(notifications).values({ visitId, notificationType, ...message });
}

export async function listNotifications(visitId: number): Promise<PatientNotification[]> {
  const rows = await db.select().from(notifications).where(eq(notifications.visitId, visitId)).orderBy(desc(notifications.id)).limit(30);
  return rows.map((row) => ({
    id: row.id,
    type: row.notificationType,
    messageAr: row.messageAr,
    messageEn: row.messageEn,
    createdAt: row.createdAt.toISOString(),
    readAt: row.readAt?.toISOString() ?? null,
  }));
}

export async function markRead(visitId: number, id: number) {
  const mine = and(eq(notifications.id, id), eq(notifications.visitId, visitId));
  const [exists] = await db.select({ id: notifications.id }).from(notifications).where(mine);
  if (!exists) throw notFound('Notification');
  await db.update(notifications).set({ readAt: new Date() }).where(and(mine, isNull(notifications.readAt)));
}

/** The patient looked at the list. A call that is still active stays unread until they answer it themselves. */
export async function markListRead(visitId: number, upToId: number) {
  // Table names are written out: Drizzle drops prefixes inside `sql`.
  const activeCall = sql`notifications.id = (
    select max(n.id) from notifications n join visits v on v.id = n.visit_id
    where n.visit_id = ${visitId} and n.notification_type = 'called' and v.current_status = 'called')`;
  await db.update(notifications).set({ readAt: new Date() }).where(
    and(eq(notifications.visitId, visitId), lte(notifications.id, upToId), isNull(notifications.readAt), sql`(${activeCall}) is not true`),
  );
}
