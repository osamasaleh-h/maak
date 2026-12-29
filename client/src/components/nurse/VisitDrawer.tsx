import { Megaphone, QrCode, UserRoundX } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { SETTABLE_STATUSES } from '../../../../shared/constants.ts';
import type { HistoryEntry, StaffAlert, StaffVisit, VisitAccess } from '../../../../shared/types.ts';
import { useAction } from '../../hooks/useAction.ts';
import { useNurseHospital } from '../../hooks/useHospital.ts';
import { usePoll } from '../../hooks/usePoll.ts';
import { api } from '../../services/api.ts';
import { common, errorText, statusLabels } from '../../translations/common.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { historyText, nurseText as n } from '../../translations/nurse.ts';
import { AlertStatusPill, VisitStatusLabel } from '../common/StatusPill.tsx';
import { Button, Dialog, Loading } from '../common/ui.tsx';
import { ReportAction, UnacknowledgedLabel } from './AlertsPanel.tsx';
import { PlaceSelect, PrioritySelect } from './dialogs.tsx';
import { ReasonField, ReasonText } from './reason.tsx';
import { ReportButtonField, ReportOffLabel } from './report-button.tsx';

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-t border-line py-5">
    <h3 className="mb-3 font-bold">{title}</h3>
    {children}
  </section>
);

function Reason({ visit, editable }: { visit: StaffVisit; editable: boolean }) {
  const { tr } = useI18n();
  const { act, busy } = useAction();
  /** null while not editing. */
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null || !editable) {
    return (
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 pt-1 text-lg"><ReasonText reason={visit.reason} /></p>
        {editable && <Button size="sm" variant="outline" onClick={() => setDraft(visit.reason ?? '')}>{tr(n.reasonEdit)}</Button>}
      </div>
    );
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        act({ run: () => api.patch(`/nurse/visits/${visit.id}/reason`, { reason: draft }), success: tr(n.saved), onDone: () => setDraft(null) });
      }}
    >
      <ReasonField value={draft} onChange={setDraft} />
      <div className="mt-3 flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>{tr(common.save)}</Button>
        <Button size="sm" variant="outline" onClick={() => setDraft(null)}>{tr(common.cancel)}</Button>
      </div>
    </form>
  );
}

type Props = { visitId: number; alerts: StaffAlert[]; onClose: () => void; onCall: (visit: StaffVisit) => void; onAccess: (access: VisitAccess) => void };

export function VisitDrawer({ visitId, alerts, onClose, onCall, onAccess }: Props) {
  const { tr, lang, time } = useI18n();
  const { act, busy } = useAction();
  const hospital = useNurseHospital();
  const [completing, setCompleting] = useState(false);
  const query = usePoll<StaffVisit>(['nurse', 'visit', visitId], `/nurse/visits/${visitId}`);
  const history = usePoll<HistoryEntry[]>(['nurse', 'history', visitId], `/nurse/visits/${visitId}/history`);
  const visit = query.data;

  if (!visit) {
    return (
      <Dialog side title={tr(n.details)} onClose={onClose}>
        {query.isError ? <p className="text-danger">{tr(errorText[query.error.code])}</p> : <Loading />}
      </Dialog>
    );
  }
  const done = visit.status === 'completed';
  const locked = busy || done;
  const patch = (part: string, body: object) => act({ run: () => api.patch(`/nurse/visits/${visit.id}/${part}`, body), success: tr(n.saved) });
  const mine = alerts.filter((a) => a.visitId === visit.id && a.status !== 'reviewed');

  const describe = (entry: HistoryEntry) => {
    const d = entry.details ?? {};
    // Names as they were at the time. The oldest entries hold only a number or letter.
    const placeThen = (kind: 'area' | 'room') => d[lang === 'ar' ? `${kind}Ar` : `${kind}En`] ?? (d[kind] ? tr(common[kind], { [kind]: d[kind] }) : '—');
    const to = entry.action === 'visit.status' ? tr(statusLabels[d.to as StaffVisit['status']]) : (d.to ?? '—');
    return tr(historyText[entry.action] ?? { ar: entry.action, en: entry.action }, { from: d.from ?? '—', to, area: placeThen('area'), room: placeThen('room') });
  };

  return (
    <Dialog side title={visit.publicVisitNumber} onClose={onClose}>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5">
        <div className="flex flex-wrap items-center gap-2"><VisitStatusLabel status={visit.status} /><ReportOffLabel visit={visit} /></div>
        {!done && (
          <div className="flex flex-wrap gap-2">
            <Button variant="teal" onClick={() => onCall(visit)}>
              <Megaphone aria-hidden size={18} /> {tr(visit.status === 'called' ? n.callAgain : n.call)}
            </Button>
            {visit.status === 'called' && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => act({ run: () => api.post(`/nurse/visits/${visit.id}/no-response`), success: tr(n.noResponseDone, { visit: visit.publicVisitNumber }) })}
              >
                <UserRoundX aria-hidden size={18} /> {tr(n.noResponse)}
              </Button>
            )}
            <Button variant="outline" onClick={() => setCompleting(true)}>{tr(n.complete)}</Button>
          </div>
        )}
      </div>
      {completing && !done && (
        <div className="mb-5 rounded-xl border border-line bg-surface p-4">
          <p className="mb-3 font-medium">{tr(n.completeConfirm, { visit: visit.publicVisitNumber })}</p>
          <div className="flex gap-2">
            <Button size="sm" disabled={busy} onClick={() => act({ run: () => api.post(`/nurse/visits/${visit.id}/complete`), success: tr(n.saved), onDone: () => setCompleting(false) })}>
              {tr(n.complete)}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setCompleting(false)}>{tr(common.cancel)}</Button>
          </div>
        </div>
      )}

      <Section title={tr(n.reason)}><Reason visit={visit} editable={!done} /></Section>

      {mine.length > 0 && (
        <Section title={tr(n.reportsPanel)}>
          <ul className="space-y-3">
            {mine.map((report) => (
              <li key={report.id} className="flex flex-wrap items-center gap-3">
                <AlertStatusPill status={report.status} />
                <span className="text-sm text-muted">{time(report.submittedAt)}</span>
                <UnacknowledgedLabel report={report} />
                <span className="ms-auto"><ReportAction report={report} /></span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {!done && (
        <>
          <Section title={tr(n.stage)}>
            <div className="flex flex-wrap gap-2">
              {SETTABLE_STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={locked}
                  aria-pressed={visit.status === status}
                  onClick={() => visit.status !== status && patch('status', { status })}
                  className="min-h-10 rounded-lg border border-line px-3 font-medium hover:bg-surface aria-pressed:border-teal-deep aria-pressed:bg-teal-wash aria-pressed:text-teal-deep"
                >
                  {tr(statusLabels[status])}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted">{tr(n.stageNote)}</p>
          </Section>

          <Section title={tr(n.place)}>
            <div className="grid grid-cols-2 gap-3">
              <label><span className="label">{tr(n.colPlace)}</span>
                <PlaceSelect places={hospital?.waitingAreas} value={visit.waitingArea?.id ?? null} disabled={locked} onChange={(waitingArea) => patch('location', { waitingArea })} />
              </label>
              <label><span className="label">{tr(n.colRoom)}</span>
                <PlaceSelect places={hospital?.rooms} value={visit.assignedRoom?.id ?? null} disabled={locked} onChange={(assignedRoom) => patch('location', { assignedRoom })} />
              </label>
            </div>
          </Section>

          <Section title={tr(n.priorityManual)}>
            <PrioritySelect value={visit.priority} disabled={locked} onChange={(priority) => patch('priority', { priority })} />
          </Section>

          <Section title={tr(n.reportButtonTitle)}>
            <ReportButtonField checked={visit.reportEnabled} disabled={locked} onChange={(enabled) => patch('report-button', { enabled })} />
          </Section>
        </>
      )}

      <Section title={tr(n.access)}>
        <p className="mb-3">{tr(visit.tokenActive ? n.accessOn : n.accessOff)}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => act({ run: () => api.post<VisitAccess>(`/nurse/visits/${visit.id}/regenerate-token`), onDone: onAccess })}>
            <QrCode aria-hidden size={17} /> {tr(n.newCode)}
          </Button>
          {visit.tokenActive && (
            <Button size="sm" variant="dangerOutline" disabled={busy} onClick={() => act({ run: () => api.post(`/nurse/visits/${visit.id}/revoke-token`), success: tr(n.saved) })}>
              {tr(n.revoke)}
            </Button>
          )}
        </div>
        <p className="mt-2 text-sm text-muted">{tr(n.newCodeNote)}</p>
      </Section>

      <Section title={tr(n.history)}>
        <ol className="space-y-2.5">
          {history.data?.map((entry) => (
            <li key={entry.id} className="flex gap-3 text-sm">
              <time dateTime={entry.createdAt} className="w-16 shrink-0 text-muted tabular-nums">{time(entry.createdAt)}</time>
              <span className="flex-1">{describe(entry)}</span>
              <span className="text-muted">{entry.username ?? tr(entry.action === 'report.submitted' ? n.patientActor : n.systemActor)}</span>
            </li>
          ))}
        </ol>
      </Section>
    </Dialog>
  );
}
