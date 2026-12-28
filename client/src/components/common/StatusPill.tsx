import { CircleCheck, CircleDot, ClipboardCheck, ClipboardList, Clock, FlaskConical, Megaphone, Stethoscope, type LucideIcon } from 'lucide-react';
import type { AlertStatus, VisitStatus } from '../../../../shared/constants.ts';
import { alertLabels, statusLabels } from '../../translations/common.ts';
import { useI18n } from '../../translations/i18n.tsx';

export const statusIcons: Record<VisitStatus, LucideIcon> = {
  registered: ClipboardList,
  assessed: ClipboardCheck,
  waiting: Clock,
  called: Megaphone,
  in_examination: Stethoscope,
  additional_tests: FlaskConical,
  completed: CircleCheck,
};
const statusTone: Record<VisitStatus, string> = {
  registered: 'text-muted',
  assessed: 'text-muted',
  waiting: 'text-amber-deep',
  called: 'text-blue',
  in_examination: 'text-teal-deep',
  additional_tests: 'text-teal-deep',
  completed: 'text-green-deep',
};

export function VisitStatusLabel({ status }: { status: VisitStatus }) {
  const { tr } = useI18n();
  const Icon = statusIcons[status];
  return (
    <span className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${statusTone[status]}`}>
      <Icon aria-hidden size={17} /> {tr(statusLabels[status])}
    </span>
  );
}

const alertTone: Record<AlertStatus, string> = {
  submitted: 'bg-danger-wash text-danger',
  acknowledged: 'bg-amber-wash text-amber-deep',
  under_review: 'bg-amber-wash text-amber-deep',
  reviewed: 'bg-green-wash text-green-deep',
};
export function AlertStatusPill({ status }: { status: AlertStatus }) {
  const { tr } = useI18n();
  const Icon = status === 'reviewed' ? CircleCheck : status === 'submitted' ? CircleDot : Clock;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-sm font-semibold whitespace-nowrap ${alertTone[status]}`}>
      <Icon aria-hidden size={15} /> {tr(alertLabels[status])}
    </span>
  );
}
