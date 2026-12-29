import { ChevronDown, Map as MapIcon } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { LocationId } from '../../../../shared/hospital.ts';
import type { PatientVisit } from '../../../../shared/types.ts';
import { useDisplaySettings } from '../../hooks/useDisplaySettings.tsx';
import { useSpeech } from '../../hooks/useSpeech.ts';
import { matchQuestion, TOPICS, type Match } from '../../services/assistant.ts';
import type { Guide } from '../../services/hospital.ts';
import { answerFor, assistantText as t, questions, type Answer } from '../../translations/assistant.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { SpeakButton } from '../accessibility/SpeakButton.tsx';
import { Button } from '../common/ui.tsx';
import { MaybeOld } from './MaybeOld.tsx';
import { ReportArea } from './ReportDialog.tsx';

type Props = { visit: PatientVisit; guide: Guide; stale: boolean; onMap: (destination: LocationId) => void; onReport: () => void };

/** Fixed answers about the visit. Everything happens on this page: no request is made and nothing is kept. */
export function Assistant({ visit, guide, stale, onMap, onReport }: Props) {
  const { tr } = useI18n();
  const { settings } = useDisplaySettings();
  const { say, stop } = useSpeech();
  const [draft, setDraft] = useState('');
  const [shown, setShown] = useState<{ match: Match; typed: boolean } | null>(null);
  const typedAnswer = useRef<HTMLDivElement>(null);
  useEffect(() => stop, [stop]);
  useEffect(() => {
    if (shown?.typed) typedAnswer.current?.scrollIntoView({ block: 'center' });
  }, [shown]);

  const show = (match: Match, typed: boolean) => {
    setShown({ match, typed });
    const { text, clip } = answerFor(match, visit, guide, tr);
    if (settings.voice) void say(text, clip);
  };
  const ask = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    show(matchQuestion(draft, guide), true);
    setDraft('');
    // Closes the phone keyboard, which would cover the answer.
    (document.activeElement as HTMLElement | null)?.blur();
  };
  const answer = shown && <AnswerCard reportEnabled={visit.reportEnabled} guide={guide} answer={answerFor(shown.match, visit, guide, tr)} stale={stale} onMap={onMap} onReport={onReport} />;

  return (
    <>
      <section className="card p-4">
        <h2 className="text-2xl font-bold">{tr(t.title)}</h2>
        <p className="mt-1 text-muted">{tr(t.notAi)}</p>
      </section>

      <section aria-label={tr(t.choose)} className="space-y-2">
        <h3 className="px-1 font-bold">{tr(t.choose)}</h3>
        {TOPICS.map((topic) => {
          const open = shown !== null && !shown.typed && shown.match.topic === topic;
          return (
            <div key={topic} className="card overflow-hidden">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => { if (open) { stop(); setShown(null); } else show({ topic }, false); }}
                className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-start text-lg font-semibold"
              >
                {tr(questions[topic])}
                <ChevronDown aria-hidden size={22} className={`shrink-0 text-teal-deep ${open ? 'rotate-180' : ''}`} />
              </button>
              {open && <div role="status" className="border-t border-line p-4">{answer}</div>}
            </div>
          );
        })}
      </section>

      <form onSubmit={ask} autoComplete="off" className="card space-y-3 p-4">
        <h3 className="font-bold">{tr(t.other)}</h3>
        <label className="block">
          <span className="mb-1 block text-muted">{tr(t.typeHere)}</span>
          {/* No spell check: some browsers send the text to an online service for it. */}
          <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={120} autoComplete="off" spellCheck={false} enterKeyHint="go" className="min-h-14 w-full rounded-lg border-2 border-line bg-white px-3 text-lg" />
        </label>
        <Button type="submit" size="lg" variant="outline" className="w-full">{tr(t.ask)}</Button>
        <div ref={typedAnswer} role="status">{shown?.typed && <div className="border-t border-line pt-4">{answer}</div>}</div>
      </form>
    </>
  );
}

function AnswerCard({ reportEnabled, guide, answer, stale, onMap, onReport }: { reportEnabled: boolean; guide: Guide; answer: Answer; stale: boolean; onMap: Props['onMap']; onReport: () => void }) {
  const { tr } = useI18n();
  return (
    <div className="space-y-3">
      {stale && answer.usesVisit && <MaybeOld />}
      <p className="text-lg font-medium">{answer.text}</p>
      <SpeakButton text={answer.text} clip={answer.clip} />
      {answer.goTo && <Button size="lg" className="w-full" onClick={() => onMap(answer.goTo!)}><MapIcon aria-hidden size={22} /> {tr(t.showOnMap)}</Button>}
      {answer.places && (
        <ul className="grid grid-cols-2 gap-2">
          {guide.places.filter((place) => place.onMap).map(({ id, name }) => (
            <li key={id}><button type="button" onClick={() => onMap(id)} className="min-h-14 w-full rounded-lg border-2 border-line bg-white px-2 py-1 font-semibold hover:bg-surface">{tr(name)}</button></li>
          ))}
        </ul>
      )}
      {answer.report && <ReportArea enabled={reportEnabled} onClick={onReport} />}
    </div>
  );
}
