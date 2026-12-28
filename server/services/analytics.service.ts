import { sql } from 'drizzle-orm';
import { eq } from 'drizzle-orm';
import { ALERT_STATUSES, VISIT_STATUSES } from '../../shared/constants.ts';
import { alerts, feedback, visits } from '../../shared/schema.ts';
import type { Analytics } from '../../shared/types.ts';
import { db } from '../database/db.ts';

/** The hospital's local time, taken from the computer running the server. PostgreSQL itself runs in UTC. */
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const iso = (date: Date | null) => date?.toISOString() ?? null;

/** Counts of every visit and report in one hospital, with no patient identifiers. README.md defines each number. */
export async function getAnalytics(hospitalId: number): Promise<Analytics> {
  const hour = sql<number>`extract(hour from ${visits.registeredAt} at time zone ${timeZone})::int`;
  const mine = eq(visits.hospitalId, hospitalId);
  const [[visitTotals], [reportTotals], [ratings], hours, byVisit, byReport] = await Promise.all([
    db.select({
      total: sql<number>`count(*)::int`,
      waiting: sql<number>`count(*) filter (where ${visits.currentStatus} = 'waiting')::int`,
      from: sql<Date | null>`min(${visits.registeredAt})`.mapWith(visits.registeredAt),
      // avg() ignores visits that have not been called yet, because the difference is null.
      wait: sql<number | null>`avg(extract(epoch from ${visits.calledAt} - ${visits.waitingStartedAt}))::float`,
      waitCount: sql<number>`count(${visits.calledAt} - ${visits.waitingStartedAt})::int`,
    }).from(visits).where(mine),
    db.select({
      pending: sql<number>`count(*) filter (where ${alerts.status} = 'submitted')::int`,
      acknowledgment: sql<number | null>`avg(extract(epoch from ${alerts.acknowledgedAt} - ${alerts.submittedAt}))::float`,
      acknowledgmentCount: sql<number>`count(${alerts.acknowledgedAt})::int`,
    }).from(alerts).innerJoin(visits, eq(visits.id, alerts.visitId)).where(mine),
    db.select({ average: sql<number | null>`avg(${feedback.rating})::float`, count: sql<number>`count(*)::int` }).from(feedback).innerJoin(visits, eq(visits.id, feedback.visitId)).where(mine),
    db.select({ hour, count: sql<number>`count(*)::int` }).from(visits).where(mine).groupBy(sql`1`),
    db.select({ status: visits.currentStatus, count: sql<number>`count(*)::int` }).from(visits).where(mine).groupBy(visits.currentStatus),
    db.select({ status: alerts.status, count: sql<number>`count(*)::int` }).from(alerts).innerJoin(visits, eq(visits.id, alerts.visitId)).where(mine).groupBy(alerts.status),
  ]);

  return {
    period: { from: iso(visitTotals!.from), to: new Date().toISOString() },
    totalVisits: visitTotals!.total,
    waitingNow: visitTotals!.waiting,
    pendingReports: reportTotals!.pending,
    waitSeconds: { average: visitTotals!.wait, count: visitTotals!.waitCount },
    acknowledgmentSeconds: { average: reportTotals!.acknowledgment, count: reportTotals!.acknowledgmentCount },
    satisfaction: ratings!,
    visitsByHour: Array.from({ length: 24 }, (_, h) => hours.find((row) => row.hour === h)?.count ?? 0),
    visitStatuses: VISIT_STATUSES.map((status) => ({ status, count: byVisit.find((row) => row.status === status)?.count ?? 0 })),
    reportStatuses: ALERT_STATUSES.map((status) => ({ status, count: byReport.find((row) => row.status === status)?.count ?? 0 })),
  };
}
