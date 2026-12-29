import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, Hand, MessageCircleWarning, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { REPORT_OFF_TEXT } from '../../../../shared/messages.ts';
import type { AlertTimeline } from '../../../../shared/types.ts';
import { api, ApiError, randomUuid } from '../../services/api.ts';
import { common, errorText } from '../../translations/common.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { patientText as p } from '../../translations/patient.ts';
import { useDisplaySettings } from '../../hooks/useDisplaySettings.tsx';
import { useSpeech } from '../../hooks/useSpeech.ts';
import { SpeakButton } from '../accessibility/SpeakButton.tsx';
import { Button, Dialog } from '../common/ui.tsx';

export function ImmediateHelp() {
  const { tr } = useI18n();
  return (
    <p className="flex items-start gap-3 rounded-xl bg-danger-wash p-4 font-medium text-danger">
      <Hand aria-hidden className="mt-0.5 shrink-0" size={22} />
      {tr(p.immediateHelp)}
    </p>
  );
}

const STICKY = 'sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10';

/**
 * The report button or, when a nurse turned it off, what to do instead. Use this wherever a report can be offered,
 * so the patient is never left without either. It gives no reason for the change and never suggests that waiting is safe.
 */
export function ReportArea({ enabled, onClick }: { enabled: boolean; onClick: () => void }) {
  const { tr } = useI18n();
  if (enabled) return <ReportButton onClick={onClick} />;
  return (
    // The listen button's own wrapper is dissolved, so that its message about a missing voice gets a full row.
    <section className={`${STICKY} flex flex-wrap items-center gap-3 rounded-2xl border-3 border-danger bg-white p-3 shadow-lg [&_[role=status]]:basis-full [&_[role=status]:empty]:hidden [&>div]:contents`}>
      <MessageCircleWarning aria-hidden size={36} className="shrink-0 text-danger" />
      <p className="min-w-0 flex-1 text-xl leading-snug font-bold">{tr(REPORT_OFF_TEXT)}</p>
      <SpeakButton
        text={tr(REPORT_OFF_TEXT)}
        clip="report-off"
        className="flex min-h-14 w-20 flex-col items-center justify-center rounded-lg border border-line bg-white px-1 text-sm leading-tight font-semibold text-navy hover:bg-surface"
      />
    </section>
  );
}

/**
 * Stays on screen above the navigation bar however long the page gets, and settles into its place once
 * the patient scrolls down to it.
 */
function ReportButton({ onClick }: { onClick: () => void }) {
  const { tr } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${STICKY} flex min-h-18 w-full items-center gap-4 rounded-2xl border-2 border-white bg-danger px-5 py-2.5 text-start text-white shadow-lg transition-colors hover:bg-[#912018]`}
    >
      <TriangleAlert aria-hidden size={36} className="shrink-0" />
      <span>
        <span className="block text-2xl leading-snug font-bold">{tr(p.conditionChanged)}</span>
        <span className="block">{tr(p.conditionHint)}</span>
      </span>
    </button>
  );
}

/** Success appears only after the server confirms the report was stored. */
export function ReportDialog({ onClose }: { onClose: () => void }) {
  const { tr } = useI18n();
  const client = useQueryClient();
  const { settings } = useDisplaySettings();
  const { say, stop } = useSpeech();
  // Kept across retries, so the server recognises the same report if the first answer was lost.
  const [clientRequestId] = useState(randomUuid);
  const send = useMutation({
    mutationFn: () => api.post<AlertTimeline>('/patient/alerts', { clientRequestId }),
    // Not awaited: a failure must show at once, not after the background refresh also times out.
    onSettled: () => void client.invalidateQueries({ queryKey: ['patient'] }),
  });
  const code = send.error instanceof ApiError ? send.error.code : 'INTERNAL';
  const alreadyReceived = send.isError && code === 'REPORT_COOLDOWN';

  /** Turned off by a nurse while this window was open. */
  const turnedOff = send.isError && code === 'REPORT_DISABLED';

  const received = send.isSuccess || alreadyReceived;
  const [spoken, clip]: [string, string?] = received
    ? [`${tr(alreadyReceived ? p.alreadyTitle : p.sentTitle)}. ${tr(p.sentBody)}`, alreadyReceived ? undefined : 'report-sent']
    : turnedOff
      ? [tr(REPORT_OFF_TEXT), 'report-off']
      : send.isError
        ? [`${tr(p.failedTitle)}. ${tr(p.failedBody)}`, 'report-failed']
        : [`${tr(p.confirmTitle)} ${tr(p.confirmBody)}`, 'report-question'];
  useEffect(() => {
    if (settings.voice) void say(spoken, clip);
  }, [settings.voice, say, spoken, clip]);
  useEffect(() => stop, [stop]);

  if (turnedOff) {
    return (
      <Dialog title={tr(p.conditionChanged)} onClose={onClose}>
        <div role="alert" className="space-y-4">
          <MessageCircleWarning aria-hidden size={56} className="text-navy" />
          <h3 className="text-xl font-bold">{spoken}</h3>
          <SpeakButton text={spoken} clip={clip} />
          <ImmediateHelp />
        </div>
        <Button size="lg" className="mt-5 w-full" onClick={onClose}>{tr(p.understood)}</Button>
      </Dialog>
    );
  }
  if (received) {
    return (
      <Dialog title={tr(p.conditionChanged)} onClose={onClose}>
        <div role="status" className="space-y-4">
          <CircleCheck aria-hidden size={56} className="text-green-deep" />
          <h3 className="text-xl font-bold">{tr(alreadyReceived ? p.alreadyTitle : p.sentTitle)}</h3>
          <p>{tr(p.sentBody)}</p>
          <SpeakButton text={spoken} clip={clip} />
          <ImmediateHelp />
        </div>
        <Button size="lg" className="mt-5 w-full" onClick={onClose}>{tr(p.understood)}</Button>
      </Dialog>
    );
  }
  return (
    <Dialog title={tr(p.conditionChanged)} onClose={onClose}>
      <div className="space-y-4">
        {send.isError ? (
          <div role="alert" className="space-y-2">
            <TriangleAlert aria-hidden size={48} className="text-danger" />
            <h3 className="text-xl font-bold text-danger">{tr(p.failedTitle)}</h3>
            <p className="font-medium">{tr(p.failedBody)}</p>
            <p className="text-sm text-muted">{tr(errorText[code])}</p>
          </div>
        ) : (
          <>
            <h3 className="text-xl font-bold">{tr(p.confirmTitle)}</h3>
            <p>{tr(p.confirmBody)}</p>
          </>
        )}
        <SpeakButton text={spoken} clip={clip} />
        <ImmediateHelp />
      </div>
      <div className="mt-5 grid gap-3">
        <Button size="lg" variant="danger" disabled={send.isPending} onClick={() => send.mutate()}>
          {tr(send.isPending ? p.sending : send.isError ? common.retry : p.confirmYes)}
        </Button>
        <Button size="lg" variant="outline" disabled={send.isPending} onClick={onClose}>{tr(common.cancel)}</Button>
      </div>
    </Dialog>
  );
}
