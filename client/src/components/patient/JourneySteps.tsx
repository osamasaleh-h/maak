import { Check, Minus } from 'lucide-react';
import type { JourneyStage } from '../../../../shared/types.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { patientText as p, stageNames } from '../../translations/patient.ts';
import { statusIcons } from '../common/StatusPill.tsx';

const markers: Record<JourneyStage['state'], string> = {
  completed: 'bg-teal-deep text-white',
  current: 'bg-navy text-white ring-4 ring-teal-deep/40',
  upcoming: 'border-2 border-line bg-white text-muted',
  skipped: 'bg-line text-muted',
};
const stateText = { completed: p.stateCompleted, current: p.stateCurrent, upcoming: p.stateUpcoming, skipped: p.stateSkipped };

/** The whole visit in one row. `iconsOnly` drops the short names, for large text and the simple screen. */
export function JourneySteps({ stages, iconsOnly = false }: { stages: JourneyStage[]; iconsOnly?: boolean }) {
  const { tr } = useI18n();
  return (
    <ol className="flex" aria-label={tr(p.journey)}>
      {stages.map(({ status, state: given }, i) => {
        // Reaching the last stage finishes it.
        const state = status === 'completed' && given === 'current' ? 'completed' : given;
        const Icon = state === 'completed' ? Check : state === 'skipped' ? Minus : statusIcons[status];
        const optional = status === 'additional_tests' && state === 'upcoming';
        return (
          <li key={status} aria-current={state === 'current' ? 'step' : undefined} className="relative flex min-w-0 flex-1 flex-col items-center gap-1.5">
            {i > 0 && <span aria-hidden className={`absolute end-1/2 top-4 h-0.5 w-full -translate-y-1/2 ${stages[i - 1]!.state === 'completed' ? 'bg-teal-deep' : 'bg-line'}`} />}
            <span aria-hidden className={`relative z-1 grid size-8 place-items-center rounded-full ${markers[state]}`}><Icon size={17} strokeWidth={state === 'completed' ? 3 : 2} /></span>
            <span className={iconsOnly ? 'sr-only' : `text-xs leading-tight ${state === 'current' ? 'font-bold' : 'text-muted'}`}>{tr(stageNames[status])}</span>
            <span className="sr-only">{tr(optional ? p.stateIfNeeded : stateText[state])}</span>
          </li>
        );
      })}
    </ol>
  );
}
