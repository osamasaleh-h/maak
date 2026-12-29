import { BellOff } from 'lucide-react';
import type { StaffVisit } from '../../../../shared/types.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { nurseText as n } from '../../translations/nurse.ts';

/** Reminds staff that this patient cannot send a report from a phone. */
export function ReportOffLabel({ visit, className = '' }: { visit: StaffVisit; className?: string }) {
  const { tr } = useI18n();
  if (visit.reportEnabled || visit.status === 'completed') return null;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md bg-amber-wash px-2 py-0.5 text-sm font-semibold whitespace-nowrap text-amber-deep ${className}`}>
      <BellOff aria-hidden size={15} className="shrink-0" /> {tr(n.reportButtonOff)}
    </span>
  );
}

/** The nurse's own decision. Never fill it in or suggest it from the priority, the reason or anything else. */
export function ReportButtonField({ checked, onChange, disabled }: { checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  const { tr } = useI18n();
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-6 shrink-0 accent-teal-deep" />
      <span>
        <span className="block font-semibold">{tr(n.reportButton)}</span>
        <span className="block text-sm text-muted">{tr(n.reportButtonHint)}</span>
      </span>
    </label>
  );
}
