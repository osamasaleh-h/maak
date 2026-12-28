import { UNACKNOWLEDGED_WARNING_SECONDS, type AlertStatus } from './constants.ts';

/** How long a report has waited for staff to confirm it, or null once someone has. Runs on the server's clock. */
export function secondsUnacknowledged(report: { status: AlertStatus; submittedAt: Date }, serverNow: Date): number | null {
  if (report.status !== 'submitted') return null;
  return Math.max(0, Math.floor((serverNow.getTime() - report.submittedAt.getTime()) / 1000));
}

/** About elapsed time only. It says nothing about how serious the report is. */
export const isUnacknowledgedTooLong = (report: { unacknowledgedSeconds: number | null }) =>
  report.unacknowledgedSeconds !== null && report.unacknowledgedSeconds >= UNACKNOWLEDGED_WARNING_SECONDS;
