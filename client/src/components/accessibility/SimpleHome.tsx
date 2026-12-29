import { Hand, HandHelping, Map as MapIcon, MapPin, MessageCircleQuestionMark, Route, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { keepTogether } from '../../../../shared/naming.ts';
import type { AlertTimeline, JourneyStage, PatientVisit } from '../../../../shared/types.ts';
import { useDisplaySettings } from '../../hooks/useDisplaySettings.tsx';
import { useSpeech } from '../../hooks/useSpeech.ts';
import { a11yText as a, placeText, statusClip, statusSpeech } from '../../translations/accessibility.ts';
import { assistantText } from '../../translations/assistant.ts';
import { alertLabels } from '../../translations/common.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { mapText as m } from '../../translations/map.ts';
import { patientText as p, statusGuide } from '../../translations/patient.ts';
import { statusIcons } from '../common/StatusPill.tsx';
import { Button, Dialog, VisitNumber } from '../common/ui.tsx';
import { FeedbackCard } from '../patient/FeedbackCard.tsx';
import { JourneySteps } from '../patient/JourneySteps.tsx';
import { MaybeOld } from '../patient/MaybeOld.tsx';
import { ImmediateHelp, ReportArea } from '../patient/ReportDialog.tsx';
import { SpeakButton } from './SpeakButton.tsx';

function Tile({ icon: Icon, label, hint, tone, onClick }: { icon: LucideIcon; label: string; hint: string; tone: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`flex min-h-28 w-full items-center gap-5 rounded-2xl border-2 p-5 text-start ${tone}`}>
      <Icon aria-hidden size={56} className="shrink-0" />
      <span>
        <span className="block text-2xl leading-snug font-bold">{label}</span>
        <span className="block">{hint}</span>
      </span>
    </button>
  );
}

type Props = { stale: boolean; visit: PatientVisit; journey?: JourneyStage[]; latest?: AlertTimeline; onReport: () => void; onJourney: () => void; onMap: () => void; onQuestions: () => void };

/** Few words, large pictures, and one button that explains the situation aloud. */
export function SimpleHome({ stale, visit, journey, latest, onReport, onJourney, onMap, onQuestions }: Props) {
  const { tr } = useI18n();
  const [helping, setHelping] = useState(false);
  const Icon = statusIcons[visit.status];
  const called = visit.status === 'called';
  const done = visit.status === 'completed';
  const place = placeText(visit, tr);
  return (
    <>
      <section aria-live="polite" className={`rounded-2xl border-2 p-4 ${called ? 'border-teal-deep bg-teal-deep text-white' : 'border-navy bg-white'}`}>
        {journey && <div className="-mx-2 mb-3 rounded-xl bg-white p-1 text-navy"><JourneySteps stages={journey} iconsOnly /></div>}
        {stale && <MaybeOld />}
        <div className="flex items-center gap-4">
          <Icon aria-hidden size={60} className={`shrink-0 ${called ? 'rtl:-scale-x-100' : 'text-teal-deep'}`} />
          <h2 className="text-3xl leading-tight font-bold">{tr(statusGuide[visit.status].title)}</h2>
        </div>
        {!done && visit.status !== 'additional_tests' && (
          <p className={`mt-3 flex items-center gap-3 border-t-2 pt-3 text-2xl font-bold ${called ? 'border-white/40' : 'border-line'}`}>
            <MapPin aria-hidden size={40} className="shrink-0" /> {place ?? tr(p.noPlace)}
          </p>
        )}
      </section>

      {called && visit.assignedRoom && <Tile icon={MapIcon} label={tr(m.toRoom, { room: keepTogether(tr(visit.assignedRoom.name)) })} hint={tr(m.tileHint)} tone="border-navy bg-white text-navy" onClick={onMap} />}
      <SpeakButton
        text={statusSpeech(visit, tr)}
        clip={statusClip(visit, tr)}
        label={tr(a.whatNow)}
        iconSize={56}
        className="flex min-h-28 w-full items-center gap-5 rounded-2xl border-2 border-navy bg-navy p-5 text-start text-2xl font-bold text-white"
      />
      {done && <FeedbackCard simple given={visit.feedbackGiven} />}
      {!done && (
        <>
          <ReportArea enabled={visit.reportEnabled} onClick={onReport} />
          <ImmediateHelp />
        </>
      )}
      {latest && !done && (
        <p className="rounded-2xl border-2 border-line bg-white p-4 text-center font-semibold">{tr(p.latestReport)}: {tr(alertLabels[latest.status])}</p>
      )}
      <Tile icon={HandHelping} label={tr(a.needHelp)} hint={tr(a.needHelpHint)} tone="border-navy bg-white text-navy" onClick={() => setHelping(true)} />
      {!called && <Tile icon={MapIcon} label={tr(m.title)} hint={tr(m.tileHint)} tone="border-navy bg-white text-navy" onClick={onMap} />}
      <Tile icon={MessageCircleQuestionMark} label={tr(assistantText.title)} hint={tr(assistantText.tileHint)} tone="border-navy bg-white text-navy" onClick={onQuestions} />
      <Tile icon={Route} label={tr(p.journey)} hint={tr(a.visitHint)} tone="border-navy bg-white text-navy" onClick={onJourney} />
      {helping && <HelpCard visitNumber={visit.publicVisitNumber} onClose={() => setHelping(false)} />}
    </>
  );
}

/** For people who cannot explain or read: a card to hold up to staff. It sends nothing, and says so. */
function HelpCard({ visitNumber, onClose }: { visitNumber: string; onClose: () => void }) {
  const { tr } = useI18n();
  const { settings } = useDisplaySettings();
  const { say, stop } = useSpeech();
  const text = tr(a.helpCard);
  useEffect(() => {
    if (settings.voice) void say(text, 'help');
    return stop;
  }, [settings.voice, say, stop, text]);
  return (
    <Dialog title={tr(a.needHelp)} onClose={onClose}>
      <div className="flex flex-col items-center gap-4 text-center">
        <Hand aria-hidden size={110} className="text-danger" />
        <p className="text-3xl font-bold">{text}</p>
        <VisitNumber className="text-4xl font-bold">{visitNumber}</VisitNumber>
        <p>{tr(a.helpInstruction)}</p>
        <SpeakButton text={text} clip="help" />
      </div>
      <Button size="lg" className="mt-5 w-full" onClick={onClose}>{tr(p.understood)}</Button>
    </Dialog>
  );
}
