import { History } from 'lucide-react';
import { useI18n } from '../../translations/i18n.tsx';
import { patientText as p } from '../../translations/patient.ts';

/** Sits on the visit information itself while the page is not connected. */
export function MaybeOld() {
  const { tr } = useI18n();
  return (
    <p className="mb-1 inline-flex items-center gap-1.5 rounded-md bg-amber-wash px-2.5 py-1 text-sm font-bold text-amber-deep ring-1 ring-amber-deep">
      <History aria-hidden size={16} /> {tr(p.maybeOldShort)}
    </p>
  );
}
