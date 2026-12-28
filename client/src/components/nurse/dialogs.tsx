import { Printer, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { EXAM_ROOMS, INITIAL_STATUSES, PRIORITIES, WAITING_AREAS, type WaitingArea } from '../../../../shared/constants.ts';
import type { StaffVisit, VisitAccess } from '../../../../shared/types.ts';
import { useAction } from '../../hooks/useAction.ts';
import { api } from '../../services/api.ts';
import { speak } from '../../services/speech.ts';
import { callAnnouncement } from '../../translations/accessibility.ts';
import { common, statusLabels } from '../../translations/common.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { nurseText as n } from '../../translations/nurse.ts';
import { Button, Dialog, VisitNumber } from '../common/ui.tsx';

export function PrioritySelect({ value, onChange, disabled }: { value: number | null; onChange: (value: number | null) => void; disabled?: boolean }) {
  const { tr } = useI18n();
  return (
    <select className="field" disabled={disabled} value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">{tr(n.notSet)}</option>
      {PRIORITIES.map((level) => (
        <option key={level} value={level}>{level === 1 ? tr(n.levelHighest) : tr(n.level, { n: level })}</option>
      ))}
    </select>
  );
}

export function AreaSelect({ value, onChange, disabled }: { value: WaitingArea | null; onChange: (value: WaitingArea | null) => void; disabled?: boolean }) {
  const { tr } = useI18n();
  return (
    <select className="field" disabled={disabled} value={value ?? ''} onChange={(e) => onChange((e.target.value || null) as WaitingArea | null)}>
      <option value="">{tr(n.notSet)}</option>
      {WAITING_AREAS.map((area) => <option key={area} value={area}>{tr(common.area, { area })}</option>)}
    </select>
  );
}

export function CreateVisitDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (access: VisitAccess) => void }) {
  const { tr } = useI18n();
  const { act, busy } = useAction();
  const [status, setStatus] = useState<(typeof INITIAL_STATUSES)[number]>('waiting');
  const [waitingArea, setWaitingArea] = useState<WaitingArea | null>('A');
  const [priority, setPriority] = useState<number | null>(null);
  return (
    <Dialog title={tr(n.createTitle)} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          act({ run: () => api.post<VisitAccess>('/nurse/visits', { status, waitingArea, priority }), onDone: onCreated });
        }}
      >
        <p className="text-muted">{tr(n.createNote)}</p>
        <label className="block">
          <span className="label">{tr(n.startingStage)}</span>
          <select className="field" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            {INITIAL_STATUSES.map((s) => <option key={s} value={s}>{tr(statusLabels[s])}</option>)}
          </select>
        </label>
        <label className="block"><span className="label">{tr(n.filterArea)}</span><AreaSelect value={waitingArea} onChange={setWaitingArea} /></label>
        <label className="block"><span className="label">{tr(n.priorityManual)}</span><PrioritySelect value={priority} onChange={setPriority} /></label>
        <Button type="submit" disabled={busy} className="w-full">{tr(n.createButton)}</Button>
      </form>
    </Dialog>
  );
}

export function QrDialog({ access, onClose }: { access: VisitAccess; onClose: () => void }) {
  const { tr, time } = useI18n();
  const { host, hostname } = new URL(access.patientUrl);
  const local = hostname === 'localhost' || hostname === '127.0.0.1';
  return (
    <Dialog title={tr(n.qrTitle)} onClose={onClose}>
      <div className="print-area flex flex-col items-center text-center">
        <p className="text-muted">{tr(common.hospital)}</p>
        <VisitNumber className="text-4xl font-bold">{access.visit.publicVisitNumber}</VisitNumber>
        <img src={access.qrDataUrl} alt={tr(n.qrTitle)} className="my-2 size-64" />
        <p className="font-semibold">{tr(n.qrScan)}</p>
        <p className="text-sm font-medium">{tr(n.slipHint)}</p>
        <p className="text-sm text-muted">{tr(n.qrValid, { time: time(access.expiresAt) })}</p>
      </div>
      {local ? (
        <p className="mt-4 rounded-lg bg-danger-wash p-3 font-medium text-danger">{tr(n.qrLocalhost)}</p>
      ) : (
        <p className="mt-4 text-center text-sm text-muted">{tr(n.qrNetwork, { host: '' })}<bdi dir="ltr">{host}</bdi></p>
      )}
      <p className="no-print mt-3 rounded-lg bg-amber-wash p-3 text-sm font-medium text-amber-deep">{tr(n.qrOnce)}</p>
      <div className="no-print mt-4 flex gap-3">
        <Button className="flex-1" onClick={() => window.print()}><Printer aria-hidden size={18} /> {tr(n.print)}</Button>
        <a href={access.patientUrl} target="_blank" rel="noreferrer" className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-line font-semibold hover:bg-surface">
          {tr(n.openPortal)}
        </a>
      </div>
    </Dialog>
  );
}

export function CallDialog({ visit, onClose }: { visit: StaffVisit; onClose: () => void }) {
  const { tr } = useI18n();
  const { act, busy } = useAction();
  const [room, setRoom] = useState<number | null>(visit.assignedRoom);
  const [aloud, setAloud] = useState(!visit.portalOpened);
  return (
    <Dialog title={tr(n.callTitle, { visit: visit.publicVisitNumber })} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          act({
            run: () => api.post(`/nurse/visits/${visit.id}/call`, { room }),
            success: tr(n.called, { visit: visit.publicVisitNumber, room: room! }),
            onDone: () => {
              onClose();
              const words = callAnnouncement(visit.publicVisitNumber, room!);
              if (aloud) void speak([words.ar, words.en]);
            },
          });
        }}
      >
        <fieldset>
          <legend className="label">{tr(n.callChoose)}</legend>
          <div className="grid grid-cols-3 gap-3">
            {EXAM_ROOMS.map((option) => (
              <label key={option} className="grid h-20 cursor-pointer place-items-center rounded-xl border-2 border-line text-3xl font-bold has-checked:border-teal-deep has-checked:bg-teal-wash has-focus-visible:outline-3 has-focus-visible:outline-blue">
                <input type="radio" name="room" required className="sr-only" checked={room === option} onChange={() => setRoom(option)} />
                {option}
              </label>
            ))}
          </div>
        </fieldset>
        {visit.portalOpened ? (
          <p className="mt-4 text-muted">{tr(n.callNote)}</p>
        ) : (
          <p className="mt-4 flex gap-3 rounded-lg bg-amber-wash p-3 font-medium text-amber-deep">
            <TriangleAlert aria-hidden size={22} className="mt-0.5 shrink-0" /> {tr(n.noPhone)}
          </p>
        )}
        <label className="my-3 flex min-h-11 cursor-pointer items-center gap-3 font-medium">
          <input type="checkbox" checked={aloud} onChange={(e) => setAloud(e.target.checked)} className="size-5 accent-teal-deep" />
          {tr(n.callAloud)}
        </label>
        <Button type="submit" size="lg" variant="teal" disabled={busy || !room} className="w-full">{tr(n.callNow)}</Button>
      </form>
    </Dialog>
  );
}
