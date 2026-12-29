import { Megaphone, Monitor, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { VISIT_STATUSES } from '../../../shared/constants.ts';
import type { NurseSummary, StaffAlert, StaffVisit, VisitAccess, VisitList } from '../../../shared/types.ts';
import { StaffShell } from '../components/common/StaffShell.tsx';
import { VisitStatusLabel } from '../components/common/StatusPill.tsx';
import { Button, ConnectionBanner, Loading, VisitNumber } from '../components/common/ui.tsx';
import { AlertsPanel } from '../components/nurse/AlertsPanel.tsx';
import { CallDialog, CreateVisitDialog, QrDialog } from '../components/nurse/dialogs.tsx';
import { ReasonText } from '../components/nurse/reason.tsx';
import { ReportOffLabel } from '../components/nurse/report-button.tsx';
import { AlarmSoundBar, ReportAlarm } from '../components/nurse/ReportAlarm.tsx';
import { VisitDrawer } from '../components/nurse/VisitDrawer.tsx';
import { useNurseHospital } from '../hooks/useHospital.ts';
import { useNow, usePoll } from '../hooks/usePoll.ts';
import { common, statusLabels } from '../translations/common.ts';
import { useI18n } from '../translations/i18n.tsx';
import { nurseText as n } from '../translations/nurse.ts';

export function NurseDashboard() {
  return (
    <StaffShell role="nurse" title={n.title}>
      <Board />
    </StaffShell>
  );
}

function Board() {
  const { tr } = useI18n();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [area, setArea] = useState('');
  const hospital = useNurseHospital();
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [calling, setCalling] = useState<StaffVisit | null>(null);
  const [access, setAccess] = useState<VisitAccess | null>(null);

  const params = new URLSearchParams({ status, ...(search.trim() && { search: search.trim() }), ...(area && { area }) }).toString();
  const list = usePoll<VisitList>(['nurse', 'visits', params], `/nurse/visits?${params}`, { background: true });
  const alerts = usePoll<StaffAlert[]>(['nurse', 'alerts'], '/nurse/alerts', { background: true });

  const pending = list.data?.summary.pendingReports ?? 0;
  const title = `${tr(n.title)} | ${tr(common.brand)}`;
  useEffect(() => {
    document.title = pending ? `(${pending}) ${title}` : title;
  }, [pending, title]);

  return (
    <>
      <ConnectionBanner queries={[list, alerts]} />
      <main className="mx-auto max-w-[1600px] space-y-5 p-4 lg:p-6">
        <AlarmSoundBar />
        <div className="flex flex-wrap items-center gap-4">
          <Summary summary={list.data?.summary} />
          <div className="ms-auto flex flex-wrap gap-3">
            <a href={hospital ? `/display/${hospital.code}` : undefined} target="_blank" className="inline-flex h-14 items-center gap-2 rounded-lg border border-line bg-white px-5 font-semibold hover:bg-surface">
              <Monitor aria-hidden size={20} /> {tr(n.display)}
            </a>
            <Button size="lg" onClick={() => setCreating(true)}><Plus aria-hidden size={20} /> {tr(n.newVisit)}</Button>
          </div>
        </div>
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <section className="card min-w-0 xl:order-none">
            <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-[1fr_auto_auto]">
              <label className="relative">
                <span className="sr-only">{tr(n.search)}</span>
                <Search aria-hidden size={18} className="absolute start-3 top-3 text-muted" />
                <input type="search" className="field ps-10" maxLength={20} placeholder={tr(n.search)} value={search} onChange={(e) => setSearch(e.target.value)} />
              </label>
              <select aria-label={tr(n.filterStatus)} className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="active">{tr(n.filterActive)}</option>
                <option value="all">{tr(n.filterAll)}</option>
                {VISIT_STATUSES.map((s) => <option key={s} value={s}>{tr(statusLabels[s])}</option>)}
              </select>
              <select aria-label={tr(n.filterArea)} className="field" value={area} onChange={(e) => setArea(e.target.value)}>
                <option value="">{tr(n.allAreas)}</option>
                {hospital?.waitingAreas.map((a) => <option key={a.id} value={a.id}>{tr(a.name)}</option>)}
              </select>
            </div>
            {!list.data ? <Loading /> : <Visits visits={list.data.visits} onOpen={setOpenId} onCall={setCalling} />}
          </section>
          <div className="max-xl:order-first"><AlertsPanel alerts={alerts.data} onOpen={setOpenId} /></div>
        </div>
        <p className="text-center text-sm text-muted">{tr(common.demoNotice)}</p>
      </main>

      {openId !== null && <VisitDrawer key={openId} visitId={openId} alerts={alerts.data ?? []} onClose={() => setOpenId(null)} onCall={setCalling} onAccess={setAccess} />}
      {creating && <CreateVisitDialog onClose={() => setCreating(false)} onCreated={(a) => { setCreating(false); setAccess(a); }} />}
      {calling && <CallDialog visit={calling} onClose={() => setCalling(null)} />}
      {access && <QrDialog access={access} onClose={() => setAccess(null)} />}
      {/* Last, so it opens above a dialog that appears at the same moment. */}
      <ReportAlarm alerts={alerts.data} updatedAt={alerts.dataUpdatedAt} stack={[openId, creating, calling?.id, access?.patientUrl].join()} />
    </>
  );
}

function Summary({ summary }: { summary?: NurseSummary }) {
  const { tr } = useI18n();
  const items = [
    { label: n.active, value: summary?.active },
    { label: n.waiting, value: summary?.waiting },
    { label: n.pending, value: summary?.pendingReports, urgent: Boolean(summary?.pendingReports) },
    { label: n.acknowledged, value: summary?.acknowledgedReports },
    { label: n.recentlyCalled, value: summary?.recentlyCalled },
  ];
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-3">
      {items.map(({ label, value, urgent }) => (
        <div key={label.en} className="flex flex-col-reverse">
          <dt className="text-sm text-muted">{tr(label)}</dt>
          <dd className={`text-3xl leading-tight font-bold tabular-nums ${urgent ? 'text-danger' : ''}`}>{value ?? '–'}</dd>
        </div>
      ))}
    </dl>
  );
}

type VisitsProps = { visits: StaffVisit[]; onOpen: (id: number) => void; onCall: (visit: StaffVisit) => void };

function Waited({ visit, now }: { visit: StaffVisit; now: number }) {
  const { tr, duration } = useI18n();
  if (!visit.waitingStartedAt) return '—';
  const start = Date.parse(visit.waitingStartedAt);
  if (visit.status === 'waiting') return <>{duration(now - start)} <span className="text-sm text-muted">{tr(n.ongoing)}</span></>;
  return visit.calledAt ? duration(Date.parse(visit.calledAt) - start) : '—';
}

function Reports({ visit }: { visit: StaffVisit }) {
  const { tr } = useI18n();
  if (visit.newReports) return <span className="font-semibold text-danger">{visit.newReports} {tr(n.newBadge)}</span>;
  if (visit.openReports) return <span className="font-semibold text-amber-deep">{visit.openReports} {tr(n.openBadge)}</span>;
  return <span className="text-muted">{tr(n.none)}</span>;
}

function Priority({ visit }: { visit: StaffVisit }) {
  const { tr } = useI18n();
  return visit.priority ? tr(n.level, { n: visit.priority }) : <span className="text-muted">{tr(n.notSet)}</span>;
}

/** Cards on phones, where the table would need sideways scrolling. */
function Visits(props: VisitsProps) {
  const { tr } = useI18n();
  if (props.visits.length === 0) return <p className="p-10 text-center text-muted">{tr(n.noVisits)}</p>;
  return (
    <>
      <div className="md:hidden"><VisitCards {...props} /></div>
      <div className="max-md:hidden"><VisitTable {...props} /></div>
    </>
  );
}

function VisitCards({ visits, onOpen, onCall }: VisitsProps) {
  const { tr, time } = useI18n();
  const now = useNow();
  return (
    <ul className="divide-y divide-line">
      {visits.map((visit) => {
        const facts = [
          { label: n.colArrival, value: time(visit.registeredAt) },
          { label: n.colWaited, value: <Waited visit={visit} now={now} /> },
          { label: n.colPlace, value: visit.waitingArea ? tr(visit.waitingArea.name) : '—' },
          { label: n.colRoom, value: visit.assignedRoom ? tr(visit.assignedRoom.name) : '—' },
          { label: n.colPriority, value: <Priority visit={visit} /> },
          { label: n.colReport, value: <Reports visit={visit} /> },
        ];
        return (
          <li key={visit.id} className={`p-4 ${visit.newReports ? 'bg-danger-wash' : ''}`}>
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-xl font-bold"><VisitNumber>{visit.publicVisitNumber}</VisitNumber></h3>
              <VisitStatusLabel status={visit.status} />
            </div>
            <p className="mt-1"><span className="text-muted">{tr(n.reason)}:</span> <ReasonText reason={visit.reason} className="font-semibold" /></p>
            <ReportOffLabel visit={visit} className="mt-2" />
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5">
              {facts.map(({ label, value }) => <div key={label.en} className="min-w-0"><dt className="text-sm text-muted">{tr(label)}</dt><dd className="break-words">{value}</dd></div>)}
            </dl>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Button variant="outline" onClick={() => onOpen(visit.id)}>{tr(n.details)}</Button>
              {visit.status !== 'completed' && <Button variant="teal" onClick={() => onCall(visit)}><Megaphone aria-hidden size={18} /> {tr(n.call)}</Button>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function VisitTable({ visits, onOpen, onCall }: VisitsProps) {
  const { tr, time } = useI18n();
  const now = useNow();
  const columns = [n.colVisit, n.reason, n.colArrival, n.colWaited, n.colPriority, n.colStatus, n.colPlace, n.colRoom, n.colReport, n.colActions];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[68rem] text-start">
        <thead className="border-b border-line text-sm text-muted">
          <tr>{columns.map((c) => <th key={c.en} scope="col" className="px-3 py-3 text-start font-medium first:ps-5 last:sticky last:end-0 last:bg-white">{tr(c)}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {visits.map((visit) => (
            <tr key={visit.id} className={visit.newReports ? 'bg-danger-wash' : 'bg-white hover:bg-surface'}>
              <th scope="row" className="py-3 ps-5 pe-3 text-start text-lg font-bold whitespace-nowrap"><VisitNumber>{visit.publicVisitNumber}</VisitNumber></th>
              <td className="max-w-56 min-w-36 px-3 py-2"><ReasonText reason={visit.reason} /><ReportOffLabel visit={visit} className="mt-1" /></td>
              <td className="px-3 whitespace-nowrap tabular-nums">{time(visit.registeredAt)}</td>
              <td className="px-3 whitespace-nowrap tabular-nums"><Waited visit={visit} now={now} /></td>
              <td className="px-3 whitespace-nowrap"><Priority visit={visit} /></td>
              <td className="px-3"><VisitStatusLabel status={visit.status} /></td>
              <td className="px-3">{visit.waitingArea ? tr(visit.waitingArea.name) : '—'}</td>
              <td className="px-3">{visit.assignedRoom ? tr(visit.assignedRoom.name) : '—'}</td>
              <td className="px-3 whitespace-nowrap"><Reports visit={visit} /></td>
              {/* Stays in view when the table is wider than its space. */}
              <td className="sticky end-0 bg-inherit px-3">
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => onOpen(visit.id)}>{tr(n.details)}</Button>
                  {visit.status !== 'completed' && (
                    <Button size="sm" variant="teal" onClick={() => onCall(visit)}><Megaphone aria-hidden size={16} /> {tr(n.call)}</Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
