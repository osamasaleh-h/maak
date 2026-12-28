import { CircleCheck, TriangleAlert } from 'lucide-react';
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

type Kind = 'success' | 'error';
type Show = (message: string, kind?: Kind) => void;
const Context = createContext<Show>(() => {});
export const useToast = () => use(Context);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; kind: Kind; id: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const show = useCallback<Show>((message, kind = 'success') => setToast({ message, kind, id: Date.now() }), []);

  useEffect(() => {
    if (!toast) return;
    // Popover puts the message above open dialogs, which cover everything else.
    const element = box.current;
    if (element?.matches(':popover-open')) element.hidePopover();
    element?.showPopover?.();
    const timer = setTimeout(() => setToast(null), toast.kind === 'error' ? 8_000 : 3_500);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <Context value={show}>
      {children}
      <div aria-live="polite">
        {toast && (
          <div
            ref={box}
            popover="manual"
            className={`fixed inset-x-0 top-auto bottom-6 mx-auto w-fit max-w-[90vw] rounded-xl px-5 py-3 font-medium text-white shadow-lg ${toast.kind === 'error' ? 'bg-danger' : 'bg-navy'}`}
          >
            <span className="flex items-center gap-3">
              {toast.kind === 'error' ? <TriangleAlert aria-hidden size={20} /> : <CircleCheck aria-hidden size={20} />}
              {toast.message}
            </span>
          </div>
        )}
      </div>
    </Context>
  );
}
