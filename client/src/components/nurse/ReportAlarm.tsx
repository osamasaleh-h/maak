import { BellOff, BellRing, Check, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { StaffAlert } from '../../../../shared/types.ts';
import { useAction } from '../../hooks/useAction.ts';
import { useNow } from '../../hooks/usePoll.ts';
import { enableSound, soundState, startAlarm, stopAlarm, stopVibration, subscribeSound, testAlarm, vibrate } from '../../services/alarm-sound.ts';
import { alarmQueue, shouldSound } from '../../services/report-alarm.ts';
import { api } from '../../services/api.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { alarmText as t, nurseText as n } from '../../translations/nurse.ts';
import { Button, VisitNumber } from '../common/ui.tsx';
import { ReasonText } from './reason.tsx';

const useSound = () => useSyncExternalStore(subscribeSound, soundState);
const VIBRATE_EVERY_MS = 2_000;
/** A tap or key press meant for the screen underneath, or a double tap, must not acknowledge a report nobody has read. */
const READ_MS = 700;

/** Always on the dashboard, so the nurse can see whether an alert would be heard. */
export function AlarmSoundBar() {
  const { tr } = useI18n();
  const sound = useSound();
  if (sound === 'on') {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <p className="flex items-center gap-2 font-medium text-green-deep"><Volume2 aria-hidden size={18} /> {tr(t.soundOn)}</p>
        <p className="text-muted">{tr(t.keepOpen)}</p>
        <Button size="sm" variant="outline" onClick={testAlarm}>{tr(t.test)}</Button>
      </div>
    );
  }
  return (
    <div role="alert" className="flex flex-wrap items-center gap-4 rounded-xl border-2 border-amber-deep bg-amber-wash p-4 text-amber-deep">
      <VolumeX aria-hidden size={28} className="shrink-0" />
      <div className="min-w-0 flex-1 basis-52">
        <p className="text-lg font-bold">{tr(sound === 'blocked' ? t.blocked : t.unsupported)}</p>
        <p>{tr(t.keepOpen)}</p>
      </div>
      {sound === 'blocked' && <Button size="lg" onClick={testAlarm}><BellRing aria-hidden size={20} /> {tr(t.enable)}</Button>}
    </div>
  );
}

type Props = {
  alerts: StaffAlert[] | undefined;
  /** When `alerts` arrived, on this device's clock. */
  updatedAt: number;
  /** Changes whenever another dialog opens or closes, so the alert can go back on top. */
  stack: string;
};

/** "A new report arrived", nothing more. It says nothing about severity and changes neither priority nor stage. */
export function ReportAlarm({ alerts, updatedAt, stack }: Props) {
  const [handled, setHandled] = useState<ReadonlySet<number>>(new Set());
  const [muted, setMuted] = useState<ReadonlySet<number>>(new Set());
  const queue = alarmQueue(alerts ?? [], handled);
  const sounding = shouldSound(queue, muted);

  useEffect(() => {
    if (!sounding) return;
    startAlarm();
    vibrate();
    const timer = setInterval(vibrate, VIBRATE_EVERY_MS);
    return () => {
      clearInterval(timer);
      stopVibration();
      stopAlarm();
    };
  }, [sounding]);

  const [report] = queue;
  if (!report) return null;
  return (
    <AlarmDialog
      report={report}
      others={queue.length - 1}
      updatedAt={updatedAt}
      stack={stack}
      sounding={sounding}
      onMute={() => setMuted(new Set(queue.map((a) => a.id)))}
      onAcknowledged={(id) => setHandled((ids) => new Set(ids).add(id))}
    />
  );
}

type DialogProps = { report: StaffAlert; others: number; updatedAt: number; stack: string; sounding: boolean; onMute: () => void; onAcknowledged: (id: number) => void };
function AlarmDialog({ report, others, updatedAt, stack, sounding, onMute, onAcknowledged }: DialogProps) {
  const { tr, duration } = useI18n();
  const { act, busy } = useAction();
  const sound = useSound();
  const now = useNow(1_000);
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [titleId, noteId] = [useId(), useId()];

  // The newest modal is on top, so opening again puts this one above a dialog that opened after it.
  useEffect(() => {
    const dialog = ref.current!;
    if (dialog.open) dialog.close();
    dialog.showModal();
    // Not the button: a key pressed while typing elsewhere would acknowledge the report.
    heading.current?.focus();
  }, [stack]);
  useEffect(() => {
    const dialog = ref.current!;
    return () => dialog.close();
  }, []);

  const [readable, setReadable] = useState<number | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setReadable(report.id), READ_MS);
    return () => clearTimeout(timer);
  }, [report.id]);

  // Counted from the server's own measurement, because this device's clock can be wrong.
  const seconds = (report.unacknowledgedSeconds ?? 0) + Math.max(0, Math.floor((now - updatedAt) / 1_000));
  const place = report.assignedRoom ?? report.waitingArea;
  const facts = [
    { label: n.reason, value: <ReasonText reason={report.reason} /> },
    { label: n.place, value: place ? tr(place.name) : tr(n.notSet) },
    { label: t.sent, value: tr(n.ago, { time: seconds < 60 ? tr(t.seconds, { n: seconds }) : duration(seconds * 1_000) }) },
  ];
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={noteId}
      onKeyDown={(event) => { if (event.key === 'Escape') event.preventDefault(); }}
      onCancel={(event) => event.preventDefault()}
      // Some browsers close a dialog on the second Escape or Back whatever the page says.
      onClose={(event) => { if (event.currentTarget.isConnected && !event.currentTarget.open) event.currentTarget.showModal(); }}
      // Solid at once: no fading in, also when it returns to the top.
      style={{ animation: 'none' }}
      className="no-print m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-danger p-0 text-white"
    >
      <div className="mx-auto flex min-h-full max-w-2xl flex-col gap-5 p-5 sm:p-8">
        <header className="flex items-center gap-3">
          <BellRing aria-hidden size={36} className="shrink-0" />
          <h2 ref={heading} id={titleId} tabIndex={-1} className="text-2xl font-bold outline-none sm:text-3xl">{tr(t.title)}</h2>
        </header>
        <p aria-live="polite" className="w-fit rounded-lg bg-white/20 px-3 py-1 text-lg font-semibold empty:hidden">{others > 0 && tr(t.others, { n: others })}</p>
        <div className="flex flex-1 flex-col justify-center gap-5">
          <VisitNumber className="w-fit text-6xl font-bold sm:text-7xl">{report.publicVisitNumber}</VisitNumber>
          <dl className="space-y-3">
            {facts.map(({ label, value }) => (
              <div key={label.en}>
                <dt className="text-white/90">{tr(label)}</dt>
                <dd className="text-2xl leading-snug font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          <p id={noteId}>{tr(t.note)}</p>
        </div>
        {sound === 'blocked' && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-3 font-semibold text-amber-deep">
            <VolumeX aria-hidden size={22} className="shrink-0" /> <span className="flex-1">{tr(t.blockedShort)}</span>
            <Button onClick={enableSound}>{tr(t.enable)}</Button>
          </div>
        )}
        <div className="grid gap-3 [&_button]:focus-visible:outline-white">
          <button
            type="button"
            disabled={busy || readable !== report.id}
            onClick={() => {
              enableSound();
              act({ run: () => api.patch(`/nurse/alerts/${report.id}/acknowledge`), onDone: () => onAcknowledged(report.id) });
            }}
            className="flex min-h-20 items-center justify-center gap-3 rounded-2xl bg-white px-6 text-2xl font-bold text-danger"
          >
            <Check aria-hidden size={30} /> {tr(n.acknowledge)}
          </button>
          {sounding ? (
            <button type="button" onClick={onMute} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-white px-6 text-lg font-semibold">
              <BellOff aria-hidden size={22} /> {tr(t.mute)}
            </button>
          ) : (
            <p role="status" className="flex min-h-14 items-center justify-center gap-2 text-center font-semibold"><BellOff aria-hidden size={20} className="shrink-0" /> {tr(t.muted)}</p>
          )}
        </div>
      </div>
    </dialog>
  );
}
