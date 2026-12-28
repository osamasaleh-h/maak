import { CircleCheck, LoaderCircle, RefreshCw, WifiOff } from 'lucide-react';
import { useState } from 'react';
import type { useConnection } from '../../hooks/usePoll.ts';
import { common } from '../../translations/common.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { patientText as p } from '../../translations/patient.ts';

type Props = { connection: ReturnType<typeof useConnection>; onRetry: () => Promise<unknown> };

/** Always visible, so a quiet page is never mistaken for a current one. */
export function ConnectionStatus({ connection: { state, lastUpdate }, onRetry }: Props) {
  const { tr, time } = useI18n();
  const [trying, setTrying] = useState(false);
  const connected = state === 'connected';
  const offline = state === 'offline';
  const Icon = connected ? CircleCheck : offline ? WifiOff : LoaderCircle;
  const retry = async () => {
    setTrying(true);
    await onRetry().catch(() => {});
    setTrying(false);
  };
  return (
    <div className={`px-4 text-sm ${connected ? 'border-b border-line bg-white py-1.5' : offline ? 'bg-danger-wash py-3 text-danger' : 'bg-amber-wash py-3 text-amber-deep'}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p role="status" className="flex items-center gap-2 font-semibold">
          <Icon aria-hidden size={18} className={`shrink-0 ${connected ? 'text-green-deep' : offline ? '' : 'animate-spin'}`} />
          {tr(connected ? p.connected : offline ? p.offline : p.reconnecting)}
        </p>
        {lastUpdate && <p className={connected ? 'text-muted' : ''}>{tr(p.lastSync, { time: time(lastUpdate) })}</p>}
        {!connected && (
          <button type="button" disabled={trying} onClick={() => void retry()} className="ms-auto inline-flex min-h-11 items-center gap-2 rounded-lg border-2 border-current bg-white px-3 font-semibold">
            <RefreshCw aria-hidden size={18} /> {tr(common.retry)}
          </button>
        )}
      </div>
      {!connected && <p className="mt-1 font-medium">{tr(offline ? p.offlineAdvice : p.maybeOld)}</p>}
    </div>
  );
}
