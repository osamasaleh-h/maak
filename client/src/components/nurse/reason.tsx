import { REASON_LENGTH } from '../../../../shared/constants.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { nurseText as n, quickReasons } from '../../translations/nurse.ts';

/** For nurses only. Never use it on patient, public or administration screens, and never read it aloud. */
export function ReasonText({ reason, className = '' }: { reason: string | null; className?: string }) {
  const { tr } = useI18n();
  if (!reason) return <span className={`opacity-75 ${className}`}>{tr(n.reasonMissing)}</span>;
  return <bdi className={`wrap-anywhere ${className}`}>{reason}</bdi>;
}

/** Quick choices only fill in the box, so the nurse can add to them. */
export function ReasonField({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const { tr } = useI18n();
  return (
    <div>
      <label className="block">
        <span className="label">{tr(n.reason)}</span>
        <input
          className="field"
          dir="auto"
          required
          autoComplete="off"
          disabled={disabled}
          minLength={REASON_LENGTH.min}
          maxLength={REASON_LENGTH.max}
          pattern={`\\s*\\S.{${REASON_LENGTH.min - 2},}\\S\\s*`}
          title={tr(n.reasonLength, REASON_LENGTH)}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      <div role="group" aria-label={tr(n.reasonQuick)} className="mt-2 flex flex-wrap gap-2">
        {quickReasons.map((choice) => (
          <button
            key={choice.en}
            type="button"
            disabled={disabled}
            aria-pressed={value === tr(choice)}
            onClick={() => onChange(tr(choice))}
            className="min-h-11 rounded-lg border border-line px-3 text-sm font-medium hover:bg-surface aria-pressed:border-teal-deep aria-pressed:bg-teal-wash aria-pressed:text-teal-deep"
          >
            {tr(choice)}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-muted">{tr(n.reasonNote)}</p>
    </div>
  );
}
