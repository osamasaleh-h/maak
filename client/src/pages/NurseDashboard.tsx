import { Megaphone, Monitor, Plus, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { VISIT_STATUSES } from '../../../shared/constants.ts';
import type { NurseSummary, StaffAlert, StaffVisit, VisitAccess, VisitList } from '../../../shared/types.ts';
import { StaffShell } from '../components/common/StaffShell.tsx';
import { VisitStatusLabel } from '../components/common/StatusPill.tsx';
import { Button, ConnectionBanner, Loading, VisitNumber } from '../components/common/ui.tsx';
import { AlertsPanel } from '../components/nurse/AlertsPanel.tsx';
import { CallDialog, CreateVisitDialog, QrDialog } from '../components/nurse/dialogs.tsx';
import { ReasonText } from '../components/nurse/reason.tsx';
import { VisitDrawer } from '../components/nurse/VisitDrawer.tsx';
import { useNurseHospital } from '../hooks/useHospital.ts';
import { useNow, usePoll } from '../hooks/usePoll.ts';
import { newReportIds } from '../services/announcements.ts';
import { chime } from '../services/speech.ts';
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

/** One chime per new report, also while the nurse is working in another tab. */
function useReportChime(alerts: StaffAlert[] | undefined) {
  const lastId = useRef<number | null>(null);
  useEffect(() => {
    if (!alerts) return;
    const next = newReportIds(alerts, lastId.current);
    lastId.current = next.lastId;
    if (next.ids.length > 0) void chime();
  }, [alerts]);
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
  useReportChime(alerts.data);

  const pending = list.data?.summary.pendingReports ?? 0;
  const title = `${tr(n.title)} | ${tr(common.brand)}`;
  useEffect(() => {
    document.title = pending ? `(${pending}) ${title}` : title;
  }, [pending, title]);

  return (
    <>
      <ConnectionBanner queries={[list, alerts]} />
      <main className="mx-auto max-w-[1600px] space-y-5 p-4 lg:p-6">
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
            {!list.data ? <Loading /> : <VisitTable visits={list.data.visits} onOpen={setOpenId} onCall={setCalling} />}
          </section>
          <div className="max-xl:order-first"><AlertsPanel alerts={alerts.data} onOpen={setOpenId} /></div>
        </div>
        <p className="text-center text-sm text-muted">{tr(common.demoNotice)}</p>
      </main>

      {openId !== null && <VisitDrawer key={openId} visitId={openId} alerts={alerts.data ?? []} onClose={() => setOpenId(null)} onCall={setCalling} onAccess={setAccess} />}
      {creating && <CreateVisitDialog onClose={() => setCreating(false)} onCreated={(a) => { setCreating(false); setAccess(a); }} />}
      {calling && <CallDialog visit={calling} onClose={() => setCalling(null)} />}
      {access && <QrDialog access={access} onClose={() => setAccess(null)} />}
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

function VisitTable({ visits, onOpen, onCall }: { visits: StaffVisit[]; onOpen: (id: number) => void; onCall: (visit: StaffVisit) => void }) {
  const { tr, time, duration } = useI18n();
  const now = useNow();
  if (visits.length === 0) return <p className="p-10 text-center text-muted">{tr(n.noVisits)}</p>;

  const waited = (visit: StaffVisit) => {
    if (!visit.waitingStartedAt) return '—';
    const start = Date.parse(visit.waitingStartedAt);
    if (visit.status === 'waiting') return <>{duration(now - start)} <span className="text-sm text-muted">{tr(n.ongoing)}</span></>;
    return visit.calledAt ? duration(Date.parse(visit.calledAt) - start) : '—';
  };
  const columns = [n.colVisit, n.reason, n.colArrival, n.colWaited, n.colPriority, n.colStatus, n.colPlace, n.colRoom, n.colReport, n.colActions];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[68rem] text-start">
        <thead className="border-b border-line text-sm text-muted">
          <tr>{columns.map((c) => <th key={c.en} scope="col" className="px-3 py-3 text-start font-medium first:ps-5">{tr(c)}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {visits.map((visit) => (
            <tr key={visit.id} className={visit.newReports ? 'bg-danger-wash' : 'hover:bg-surface'}>
              <th scope="row" className="py-3 ps-5 pe-3 text-start text-lg font-bold whitespace-nowrap"><VisitNumber>{visit.publicVisitNumber}</VisitNumber></th>
              <td className="max-w-56 px-3"><ReasonText reason={visit.reason} /></td>
              <td className="px-3 whitespace-nowrap tabular-nums">{time(visit.registeredAt)}</td>
              <td className="px-3 whitespace-nowrap tabular-nums">{waited(visit)}</td>
              <td className="px-3 whitespace-nowrap">{visit.priority ? tr(n.level, { n: visit.priority }) : <span className="text-muted">{tr(n.notSet)}</span>}</td>
              <td className="px-3"><VisitStatusLabel status={visit.status} /></td>
              <td className="px-3">{visit.waitingArea ? tr(visit.waitingArea.name) : '—'}</td>
              <td className="px-3">{visit.assignedRoom ? tr(visit.assignedRoom.name) : '—'}</td>
              <td className="px-3 font-semibold whitespace-nowrap">
                {visit.newReports ? <span className="text-danger">{visit.newReports} {tr(n.newBadge)}</span>
                  : visit.openReports ? <span className="text-amber-deep">{visit.openReports} {tr(n.openBadge)}</span>
                  : <span className="font-normal text-muted">{tr(n.none)}</span>}
              </td>
              <td className="px-3">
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
