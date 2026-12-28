import type { AlertStatus } from '../../shared/constants.ts';

/**
 * Whether staff should be reminded of a report nobody has confirmed. Only elapsed time on the server's clock:
 * it says nothing about how serious the report is, and changes neither priority nor stage.
 */
export function reminderState(report: { status: AlertStatus; submittedAt: Date }, now: Date, reminderSeconds: number) {
  if (report.status !== 'submitted') return { unacknowledgedSeconds: null, overdue: false };
  const seconds = Math.max(0, Math.floor((now.getTime() - report.submittedAt.getTime()) / 1000));
  return { unacknowledgedSeconds: seconds, overdue: seconds >= reminderSeconds };
}
