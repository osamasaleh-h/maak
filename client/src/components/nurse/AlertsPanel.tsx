import { BellRing, TimerReset } from 'lucide-react';
import type { AlertStatus } from '../../../../shared/constants.ts';
import type { AlertTimeline, StaffAlert } from '../../../../shared/types.ts';
import { useAction } from '../../hooks/useAction.ts';
import { useNow } from '../../hooks/usePoll.ts';
import { api } from '../../services/api.ts';
import { useI18n, type Text } from '../../translations/i18n.tsx';
import { nurseText as n } from '../../translations/nurse.ts';
import { AlertStatusPill } from '../common/StatusPill.tsx';
import { Button, Loading, VisitNumber } from '../common/ui.tsx';
import { ReasonText } from './reason.tsx';

const nextStep: Partial<Record<AlertStatus, { path: string; label: Text }>> = {
  submitted: { path: 'acknowledge', label: n.acknowledge },
  acknowledged: { path: 'review', label: n.startReview },
  under_review: { path: 'resolve', label: n.markReviewed },
};

export function UnacknowledgedLabel({ report }: { report: Pick<AlertTimeline, 'unacknowledgedSeconds' | 'overdue'> }) {
  const { tr } = useI18n();
  if (!report.overdue) return null;
  const seconds = report.unacknowledgedSeconds!;
  return (
    <p className="inline-flex items-center gap-1.5 rounded-md bg-danger px-2.5 py-1 text-sm font-bold text-white">
      <TimerReset aria-hidden size={16} /> {seconds < 60 ? tr(n.unacknowledgedSeconds, { n: seconds }) : tr(n.unacknowledgedFor, { n: Math.floor(seconds / 60) })}
    </p>
  );
}

export function ReportAction({ report }: { report: Pick<AlertTimeline, 'id' | 'status'> }) {
  const { tr } = useI18n();
  const { act, busy } = useAction();
  const step = nextStep[report.status];
  if (!step) return null;
  return (
    <Button
      size="sm"
      variant={report.status === 'submitted' ? 'danger' : 'primary'}
      disabled={busy}
      onClick={() => act({ run: () => api.patch(`/nurse/alerts/${report.id}/${step.path}`) })}
    >
      {tr(step.label)}
    </Button>
  );
}

function AlertCard({ alert, onOpen }: { alert: StaffAlert; onOpen: (visitId: number) => void }) {
  const { tr, time, duration } = useI18n();
  const now = useNow();
  const isNew = alert.status === 'submitted';
  const at = alert.assignedRoom ?? alert.waitingArea;
  const place = at && tr(at.name);
  return (
    <li className={`rounded-xl border p-4 ${isNew ? 'border-danger bg-danger-wash' : 'border-line bg-white'}`}>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => onOpen(alert.visitId)} className="text-xl font-bold underline-offset-4 hover:underline">
          <VisitNumber>{alert.publicVisitNumber}</VisitNumber>
        </button>
        <AlertStatusPill status={alert.status} />
      </div>
      <p className="mt-1 text-sm">
        {time(alert.submittedAt)} · {tr(n.ago, { time: duration(now - Date.parse(alert.submittedAt)) })}
        {place && ` · ${place}`}
      </p>
      <p className="mt-1 text-sm">{tr(n.reason)}: <ReasonText reason={alert.reason} className="font-semibold" /></p>
      <div className="mt-2 empty:hidden"><UnacknowledgedLabel report={alert} /></div>
      {alert.acknowledgedAt && (
        <p className="text-sm text-muted">{tr(n.acknowledge)}: {time(alert.acknowledgedAt)} {alert.acknowledgedBy && tr(n.by, { name: alert.acknowledgedBy })}</p>
      )}
      {alert.reviewedAt && (
        <p className="text-sm text-muted">{tr(n.markReviewed)}: {time(alert.reviewedAt)} {alert.reviewedBy && tr(n.by, { name: alert.reviewedBy })}</p>
      )}
      {alert.status !== 'reviewed' && <div className="mt-3"><ReportAction report={alert} /></div>}
    </li>
  );
}

export function AlertsPanel({ alerts, onOpen }: { alerts?: StaffAlert[]; onOpen: (visitId: number) => void }) {
  const { tr } = useI18n();
  const fresh = alerts?.filter((a) => a.status === 'submitted') ?? [];
  const inProgress = alerts?.filter((a) => a.status === 'acknowledged' || a.status === 'under_review') ?? [];
  const reviewed = alerts?.filter((a) => a.status === 'reviewed').reverse() ?? [];
  const open = [...fresh, ...inProgress];
  const list = (items: StaffAlert[]) => <ul className="space-y-3">{items.map((a) => <AlertCard key={a.id} alert={a} onOpen={onOpen} />)}</ul>;
  return (
    <section aria-label={tr(n.reportsPanel)} className="card p-4">
      <header className="mb-4 flex items-center gap-2">
        <BellRing aria-hidden size={20} />
        <h2 className="text-lg font-bold">{tr(n.reportsPanel)}</h2>
        <span aria-live="polite" className="ms-auto text-sm font-semibold text-muted">{open.length > 0 && tr(n.unresolved, { n: open.length })}</span>
      </header>
      {!alerts ? <Loading /> : open.length ? list(open) : <p className="py-4 text-muted">{tr(n.noReports)}</p>}
      {reviewed.length > 0 && (
        <details className="mt-4 border-t border-line pt-3">
          <summary className="mb-3 font-semibold text-muted">{tr(n.reviewedGroup, { n: reviewed.length })}</summary>
          {list(reviewed)}
        </details>
      )}
    </section>
  );
}
