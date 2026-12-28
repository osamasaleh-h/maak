import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Angry, CircleCheck, Frown, Laugh, Meh, Smile } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FEEDBACK_CATEGORIES } from '../../../../shared/constants.ts';
import { useDisplaySettings } from '../../hooks/useDisplaySettings.tsx';
import { useSpeech } from '../../hooks/useSpeech.ts';
import { api, ApiError } from '../../services/api.ts';
import { whenQuiet } from '../../services/speech.ts';
import { errorText } from '../../translations/common.ts';
import { categoryLabels, feedbackText as f, ratingLabels } from '../../translations/feedback.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { SpeakButton } from '../accessibility/SpeakButton.tsx';
import { Button } from '../common/ui.tsx';

const faces = [Angry, Frown, Meh, Smile, Laugh];

/** Shown after the visit ends. `given` comes from the server, so thanks appear only once the rating is stored. */
export function FeedbackCard({ given, simple = false }: { given: boolean; simple?: boolean }) {
  const { tr } = useI18n();
  const client = useQueryClient();
  const { settings } = useDisplaySettings();
  const { say } = useSpeech();
  const [rating, setRating] = useState<number | null>(null);
  const [category, setCategory] = useState<(typeof FEEDBACK_CATEGORIES)[number] | null>(null);
  const send = useMutation({
    mutationFn: () => api.post('/patient/feedback', { rating, category }),
    onError: (error) => {
      // The first answer was lost on the way, but the rating is stored.
      if (error instanceof ApiError && error.code === 'FEEDBACK_EXISTS') void client.invalidateQueries({ queryKey: ['patient', 'visit'] });
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['patient', 'visit'] }),
  });

  const text = given ? tr(f.thanksTitle) : `${tr(f.title)} ${tr(f.note)}`;
  const clip = given ? 'feedback-thanks' : 'feedback-question';
  const spoken = useRef(given ? clip : '');
  useEffect(() => {
    if (!settings.voice || spoken.current === clip) return;
    return whenQuiet(() => {
      spoken.current = clip;
      void say(text, clip);
    });
  }, [settings.voice, say, text, clip]);

  if (given) {
    return (
      <section role="status" className="card flex flex-wrap items-center gap-4 p-5">
        <CircleCheck aria-hidden size={simple ? 56 : 40} className="shrink-0 text-green-deep" />
        <h2 className={`flex-1 font-bold ${simple ? 'text-2xl' : 'text-xl'}`}>{tr(f.thanksTitle)}</h2>
      </section>
    );
  }

  const choose = (value: number) => {
    setRating(value);
    if (settings.voice) void say(tr(ratingLabels[value - 1]!));
  };
  const failed = send.error instanceof ApiError ? send.error.code : 'INTERNAL';
  return (
    <section className={`space-y-4 bg-white p-5 ${simple ? 'rounded-2xl border-2 border-navy' : 'card'}`}>
      <div>
        <h2 className={`font-bold ${simple ? 'text-2xl' : 'text-xl'}`}>{tr(f.title)}</h2>
        <p className="mt-1 text-muted">{tr(f.note)}</p>
      </div>
      <SpeakButton text={text} clip={clip} />
      <div role="group" aria-label={tr(f.title)} className={simple ? 'space-y-2' : 'grid grid-cols-5 gap-1.5'}>
        {ratingLabels.map((label, i) => {
          const Face = faces[i]!;
          const chosen = rating === i + 1;
          return (
            <button
              key={i}
              type="button"
              aria-pressed={chosen}
              onClick={() => choose(i + 1)}
              className={`flex w-full items-center rounded-xl border-2 font-semibold ${simple ? 'min-h-18 gap-4 px-4 text-xl' : 'min-h-24 flex-col justify-center gap-1 text-center text-sm leading-tight'} ${chosen ? 'border-teal-deep bg-teal-deep text-white' : 'border-line bg-white'}`}
            >
              <Face aria-hidden size={simple ? 48 : 34} className="shrink-0" /> <span>{tr(label)}</span>
            </button>
          );
        })}
      </div>
      {rating !== null && (
        <>
          <fieldset>
            <legend className="mb-2 font-semibold">{tr(f.about)}</legend>
            <div className="flex flex-wrap gap-2">
              {FEEDBACK_CATEGORIES.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={category === id}
                  onClick={() => setCategory(category === id ? null : id)}
                  className={`min-h-11 rounded-lg border-2 px-4 font-medium ${category === id ? 'border-teal-deep bg-teal-deep text-white' : 'border-line bg-white'}`}
                >
                  {tr(categoryLabels[id])}
                </button>
              ))}
            </div>
          </fieldset>
          <Button size="lg" variant="teal" className="w-full" disabled={send.isPending} onClick={() => send.mutate()}>{tr(send.isPending ? f.sending : f.send)}</Button>
        </>
      )}
      <div role="alert">
        {send.isError && failed !== 'FEEDBACK_EXISTS' && <p className="rounded-lg bg-danger-wash p-3 font-medium text-danger">{tr(errorText[failed])}</p>}
      </div>
    </section>
  );
}
