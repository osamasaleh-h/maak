import { aliasedTable, and, desc, eq, gt, inArray, ne, or } from 'drizzle-orm';
import { REPORT_COOLDOWN_SECONDS, type AlertStatus } from '../../shared/constants.ts';
import { messages, REPORT_OFF_TEXT } from '../../shared/messages.ts';
import { alerts, rooms, users, visits, waitingAreas } from '../../shared/schema.ts';
import type { AlertTimeline, StaffAlert } from '../../shared/types.ts';
import { config } from '../config.ts';
import { db } from '../database/db.ts';
import { AppError, notFound } from '../utils/errors.ts';
import { reminderState } from '../utils/reminder.ts';
import { audit } from './audit.service.ts';
import { toPlace, visitsOf, type Staff } from './hospitals.service.ts';
import { notify } from './notifications.service.ts';
import { lockVisit } from './visits.service.ts';

const toTimeline = (alert: typeof alerts.$inferSelect): AlertTimeline => ({
  id: alert.id,
  status: alert.status,
  submittedAt: alert.submittedAt.toISOString(),
  acknowledgedAt: alert.acknowledgedAt?.toISOString() ?? null,
  reviewStartedAt: alert.reviewStartedAt?.toISOString() ?? null,
  reviewedAt: alert.reviewedAt?.toISOString() ?? null,
  ...reminderState(alert, new Date(), config.REPORT_REMINDER_SECONDS),
});

/**
 * Stores the report. It never changes priority or stage: people decide those.
 * An unanswered report does not block another one; only rapid repeat taps are refused.
 * A retry of a stored report is recognised first, so it succeeds even if a nurse has turned the button off since.
 */
export async function submitReport(visitId: number, clientRequestId: string): Promise<{ alert: AlertTimeline; created: boolean }> {
  return db.transaction(async (tx) => {
    const visit = await lockVisit(tx, visitId);
    const [repeat] = await tx.select().from(alerts).where(and(eq(alerts.visitId, visitId), eq(alerts.clientRequestId, clientRequestId)));
    if (repeat) return { alert: toTimeline(repeat), created: false };
    if (visit.currentStatus === 'completed') throw new AppError(409, 'VISIT_COMPLETED', 'This visit is already completed');
    if (!visit.reportEnabled) throw new AppError(409, 'REPORT_DISABLED', REPORT_OFF_TEXT.en);

    const [last] = await tx.select().from(alerts).where(eq(alerts.visitId, visitId)).orderBy(desc(alerts.id)).limit(1);
    const wait = last ? REPORT_COOLDOWN_SECONDS - (Date.now() - last.submittedAt.getTime()) / 1000 : 0;
    if (wait > 0) throw new AppError(429, 'REPORT_COOLDOWN', 'A report was already received moments ago', Math.ceil(wait));

    const [alert] = await tx.insert(alerts).values({ visitId, clientRequestId, submittedAt: new Date() }).returning();
    await audit(tx, { userId: null, visitId, action: 'report.submitted', entityType: 'alert', entityId: alert!.id });
    return { alert: toTimeline(alert!), created: true };
  });
}

export async function listVisitReports(visitId: number): Promise<AlertTimeline[]> {
  const rows = await db.select().from(alerts).where(eq(alerts.visitId, visitId)).orderBy(desc(alerts.id));
  return rows.map(toTimeline);
}

/** Every unreviewed report, plus those reviewed in the last 12 hours. */
export async function listStaffAlerts(hospitalId: number): Promise<StaffAlert[]> {
  const acknowledger = aliasedTable(users, 'acknowledger');
  const reviewer = aliasedTable(users, 'reviewer');
  const rows = await db
    .select({
      alert: alerts,
      publicVisitNumber: visits.publicVisitNumber,
      reason: visits.visitReason,
      area: waitingAreas,
      room: rooms,
      acknowledgedBy: acknowledger.username,
      reviewedBy: reviewer.username,
    })
    .from(alerts)
    .innerJoin(visits, eq(visits.id, alerts.visitId))
    .leftJoin(rooms, eq(rooms.id, visits.roomId))
    .leftJoin(waitingAreas, eq(waitingAreas.id, visits.waitingAreaId))
    .leftJoin(acknowledger, eq(acknowledger.id, alerts.acknowledgedBy))
    .leftJoin(reviewer, eq(reviewer.id, alerts.reviewedBy))
    .where(and(eq(visits.hospitalId, hospitalId), or(ne(alerts.status, 'reviewed'), gt(alerts.reviewedAt, new Date(Date.now() - 12 * 3_600_000)))))
    .orderBy(alerts.submittedAt);
  return rows.map(({ alert, area, room, ...rest }) => ({ ...toTimeline(alert), visitId: alert.visitId, waitingArea: toPlace(area), assignedRoom: toPlace(room), ...rest }));
}

const steps = {
  acknowledge: { from: 'submitted', to: 'acknowledged' },
  review: { from: 'acknowledged', to: 'under_review' },
  resolve: { from: 'under_review', to: 'reviewed' },
} as const satisfies Record<string, { from: AlertStatus; to: AlertStatus }>;

export async function advanceReport(staff: Staff, id: number, step: keyof typeof steps): Promise<AlertTimeline> {
  const { from, to } = steps[step];
  const now = new Date();
  const changes = {
    acknowledge: { acknowledgedAt: now, acknowledgedBy: staff.id },
    review: { reviewStartedAt: now },
    resolve: { reviewedAt: now, reviewedBy: staff.id },
  }[step];

  // Reports belong to a hospital through their visit. Another hospital's report looks like a missing one.
  const mine = and(eq(alerts.id, id), inArray(alerts.visitId, visitsOf(staff.hospitalId)));
  return db.transaction(async (tx) => {
    // The status condition lets exactly one of two simultaneous clicks win.
    const [alert] = await tx.update(alerts).set({ status: to, ...changes }).where(and(mine, eq(alerts.status, from))).returning();
    if (!alert) {
      const [exists] = await tx.select({ id: alerts.id }).from(alerts).where(mine);
      throw exists ? new AppError(409, 'INVALID_TRANSITION', 'This report was already updated') : notFound('Report');
    }
    if (step === 'acknowledge') await notify(tx, alert.visitId, 'report_acknowledged', messages.reportAcknowledged());
    if (step === 'resolve') await notify(tx, alert.visitId, 'report_reviewed', messages.reportReviewed());
    await audit(tx, { userId: staff.id, visitId: alert.visitId, action: `report.${to}`, entityType: 'alert', entityId: id });
    return toTimeline(alert);
  });
}
