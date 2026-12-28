import type { UseQueryResult } from '@tanstack/react-query';
import { Languages, LoaderCircle, WifiOff, X } from 'lucide-react';
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useConnection } from '../../hooks/usePoll.ts';
import type { ApiError } from '../../services/api.ts';
import { common } from '../../translations/common.ts';
import { useI18n } from '../../translations/i18n.tsx';

const variants = {
  primary: 'bg-navy text-white hover:bg-navy-soft',
  teal: 'bg-teal-deep text-white hover:bg-[#115e59]',
  danger: 'bg-danger text-white hover:bg-[#912018]',
  outline: 'border border-line bg-white text-navy hover:bg-surface',
  dangerOutline: 'border border-danger/40 bg-white text-danger hover:bg-danger-wash',
};
const sizes = { sm: 'h-9 px-3 text-sm', md: 'h-11 px-4', lg: 'min-h-14 px-6 py-3 text-lg' };

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants; size?: keyof typeof sizes };
export function Button({ variant = 'primary', size = 'md', className = '', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    />
  );
}

/** `light` is the white version, for navy backgrounds. */
export function Brand({ light = false, className = 'h-10' }: { light?: boolean; className?: string }) {
  const { tr } = useI18n();
  return <img src={light ? '/logo-light.svg' : '/logo.svg'} alt={tr(common.brand)} width={1188} height={632} className={`w-auto max-w-none shrink-0 ${className}`} />;
}

/** `compact` keeps the same letter size when the patient enlarges the text, for a header that must stay on one line. */
export function LanguageToggle({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  const { lang, setLang } = useI18n();
  const other = lang === 'ar' ? 'en' : 'ar';
  return (
    <button
      type="button"
      lang={other}
      onClick={() => setLang(other)}
      className={`inline-flex h-11 items-center rounded-lg font-medium ${compact ? 'gap-1.5 px-1.5 text-[16px]' : 'gap-2 px-3'} ${light ? 'text-white hover:bg-white/10' : 'text-navy hover:bg-navy/5'}`}
    >
      <Languages aria-hidden size={18} />
      {other === 'en' ? 'English' : 'العربية'}
    </button>
  );
}

/** Visit numbers always read left to right, also inside Arabic text. */
export const VisitNumber = ({ children, className = '' }: { children: string; className?: string }) => (
  <bdi dir="ltr" className={`whitespace-nowrap tabular-nums ${className}`}>{children}</bdi>
);

export function Loading({ label }: { label?: string }) {
  const { tr } = useI18n();
  return (
    <p role="status" className="flex items-center justify-center gap-3 p-10 text-muted">
      <LoaderCircle aria-hidden className="animate-spin" /> {label ?? tr(common.loading)}
    </p>
  );
}

/** For staff pages. Patients get the more detailed `ConnectionStatus`. */
export function ConnectionBanner({ queries }: { queries: UseQueryResult<unknown, ApiError>[] }) {
  const { tr, time } = useI18n();
  const { state, lastUpdate } = useConnection(queries);
  const offline = state !== 'connected';
  return (
    <div role="status">
      {offline && (
        <p className="flex flex-wrap items-center justify-center gap-x-3 bg-amber-wash px-4 py-2.5 text-center font-medium text-amber-deep">
          <WifiOff aria-hidden size={18} />
          <span>{tr(common.offline)}</span>
          {lastUpdate && <span>{tr(common.offlineSince, { time: time(lastUpdate) })}</span>}
        </p>
      )}
    </div>
  );
}

type DialogProps = { title: string; onClose: () => void; children: ReactNode; side?: boolean };
/** Native dialog: keeps focus inside, closes with Escape, and returns focus afterwards. */
export function Dialog({ title, onClose, children, side = false }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { tr } = useI18n();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const shape = side
    ? 'my-0 me-0 h-dvh max-h-none w-full max-w-lg rounded-none'
    : 'w-[calc(100%-2rem)] max-w-md rounded-2xl';
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={`${shape} overflow-y-auto bg-white p-0 shadow-xl`}
    >
      <header className="no-print sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-white py-3 ps-5 pe-3">
        <h2 id={titleId} className="text-lg font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label={tr(common.close)} className="grid size-11 place-items-center rounded-lg hover:bg-surface">
          <X aria-hidden size={20} />
        </button>
      </header>
      <div className="p-5">{children}</div>
    </dialog>
  );
}
