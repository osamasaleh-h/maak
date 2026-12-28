import { UserRoundSearch } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { isUnacknowledgedTooLong } from '../../../../shared/rules.ts';
import type { AlertTimeline } from '../../../../shared/types.ts';
import { useDisplaySettings } from '../../hooks/useDisplaySettings.tsx';
import { useSpeech } from '../../hooks/useSpeech.ts';
import { whenQuiet } from '../../services/speech.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { patientText as p } from '../../translations/patient.ts';
import { SpeakButton } from '../accessibility/SpeakButton.tsx';

const CLIP = 'report-unconfirmed';

/** Sends the patient to a person when nobody has confirmed their report in time. */
export function UnconfirmedReport({ reports }: { reports: AlertTimeline[] | undefined }) {
  const { tr } = useI18n();
  const { settings } = useDisplaySettings();
  const { say } = useSpeech();
  const spoken = useRef(new Set<number>());
  const reportId = reports?.find(isUnacknowledgedTooLong)?.id;
  const text = `${tr(p.unconfirmedTitle)}. ${tr(p.unconfirmedBody)}`;

  useEffect(() => {
    if (reportId === undefined || !settings.voice || spoken.current.has(reportId)) return;
    return whenQuiet(() => {
      spoken.current.add(reportId);
      void say(text, CLIP);
    });
  }, [reportId, settings.voice, say, text]);

  return (
    <div role="alert">
      {reportId !== undefined && (
        <section className="rounded-2xl border-2 border-danger bg-danger-wash p-5">
          <div className="flex items-start gap-4 text-danger">
            <UserRoundSearch aria-hidden size={44} className="shrink-0" />
            <div>
              <h2 className="text-xl font-bold">{tr(p.unconfirmedTitle)}</h2>
              <p className="mt-1 text-lg font-semibold">{tr(p.unconfirmedBody)}</p>
            </div>
          </div>
          <div className="mt-4"><SpeakButton text={text} clip={CLIP} /></div>
        </section>
      )}
    </div>
  );
}
