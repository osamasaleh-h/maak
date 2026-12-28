import { CircleStop, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { useSpeech } from '../../hooks/useSpeech.ts';
import { a11yText as a } from '../../translations/accessibility.ts';
import { useI18n } from '../../translations/i18n.tsx';

type Props = { text: string; clip?: string; label?: string; className?: string; iconSize?: number };

/** Reads the text aloud; pressing again stops it. Explains what to do when the device cannot speak. */
export function SpeakButton({ text, clip, label, className, iconSize = 22 }: Props) {
  const { tr } = useI18n();
  const { say, stop, speaking, problem } = useSpeech();
  const [mine, setMine] = useState(false);
  const active = mine && speaking;
  const Icon = active ? CircleStop : Volume2;
  const press = async () => {
    if (active) return stop();
    setMine(true);
    await say(text, clip);
    setMine(false);
  };
  return (
    <div>
      <button
        type="button"
        onClick={() => void press()}
        className={className ?? 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-white px-4 font-semibold text-navy hover:bg-surface'}
      >
        <Icon aria-hidden size={iconSize} className="shrink-0 rtl:-scale-x-100" />
        <span>{active ? tr(a.stop) : (label ?? tr(a.listen))}</span>
      </button>
      <div role="status">
        {problem && <p className="mt-2 font-medium text-amber-deep">{tr(problem === 'failed' ? a.voiceFailed : a.noVoice)}</p>}
      </div>
    </div>
  );
}
