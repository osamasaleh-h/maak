import { Check, Minus } from 'lucide-react';
import type { ReactNode } from 'react';
import { ALERT_STATUSES } from '../../../../shared/constants.ts';
import type { AlertTimeline, JourneyStage } from '../../../../shared/types.ts';
import { alertLabels, statusLabels } from '../../translations/common.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { patientText as p } from '../../translations/patient.ts';

type State = JourneyStage['state'];
const markers: Record<State, string> = {
  completed: 'bg-teal-deep text-white',
  current: 'bg-white ring-[6px] ring-inset ring-teal-deep',
  upcoming: 'bg-white ring-2 ring-inset ring-line',
  skipped: 'bg-line text-muted',
};

function Step({ state, title, note, last }: { state: State; title: string; note: ReactNode; last: boolean }) {
  const isCurrent = state === 'current';
  return (
    <li aria-current={isCurrent ? 'step' : undefined} className="relative flex gap-4 pb-6 last:pb-0">
      {!last && <span aria-hidden className={`absolute start-3.5 top-7 bottom-0 w-0.5 -translate-x-1/2 rtl:translate-x-1/2 ${state === 'completed' ? 'bg-teal-deep' : 'bg-line'}`} />}
      <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full ${markers[state]}`}>
        {state === 'completed' && <Check size={17} strokeWidth={3} />}
        {state === 'skipped' && <Minus size={16} />}
      </span>
      <div>
        <p className={isCurrent ? 'text-lg leading-7 font-bold' : state === 'completed' ? 'leading-7 font-semibold' : 'leading-7 text-muted'}>{title}</p>
        <p className={`text-sm ${isCurrent ? 'font-semibold text-teal-deep' : 'text-muted'}`}>{note}</p>
      </div>
    </li>
  );
}

export function JourneyTimeline({ stages }: { stages: JourneyStage[] }) {
  const { tr, time } = useI18n();
  const note = (stage: JourneyStage) => {
    if (stage.state === 'completed') return `${tr(p.stateCompleted)} · ${time(stage.at!)}`;
    if (stage.state === 'current') return stage.status === 'completed' ? `${tr(p.stateCompleted)} · ${time(stage.at!)}` : tr(p.stateCurrent);
    if (stage.state === 'skipped') return tr(p.stateSkipped);
    return tr(stage.status === 'additional_tests' ? p.stateIfNeeded : p.stateUpcoming);
  };
  return (
    <ol>
      {stages.map((stage, i) => (
        <Step
          key={stage.status}
          state={stage.state === 'current' && stage.status === 'completed' ? 'completed' : stage.state}
          title={tr(statusLabels[stage.status])}
          note={note(stage)}
          last={i === stages.length - 1}
        />
      ))}
    </ol>
  );
}

export function ReportTimeline({ report }: { report: AlertTimeline }) {
  const { tr, time } = useI18n();
  const reachedAt = [report.submittedAt, report.acknowledgedAt, report.reviewStartedAt, report.reviewedAt];
  return (
    <ol>
      {ALERT_STATUSES.map((status, i) => {
        const at = reachedAt[i];
        return (
          <Step
            key={status}
            state={at ? 'completed' : 'upcoming'}
            title={tr(alertLabels[status])}
            note={at ? time(at) : '—'}
            last={i === ALERT_STATUSES.length - 1}
          />
        );
      })}
    </ol>
  );
}
