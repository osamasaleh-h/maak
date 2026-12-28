import { Maximize, Volume2, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { DEFAULT_HOSPITAL_CODE } from '../../../shared/constants.ts';
import { splitName, type Name } from '../../../shared/naming.ts';
import type { PublicCall, PublicCalls } from '../../../shared/types.ts';
import { Brand, LanguageToggle, VisitNumber } from '../components/common/ui.tsx';
import { useConnection, useNow, usePoll } from '../hooks/usePoll.ts';
import { pendingAnnouncements } from '../services/announcements.ts';
import { chime, speak } from '../services/speech.ts';
import { callAnnouncement } from '../translations/accessibility.ts';
import { common } from '../translations/common.ts';
import { displayText as d } from '../translations/display.ts';
import { useI18n, type Lang, type Text } from '../translations/i18n.tsx';

const LANGUAGES: Lang[] = ['ar', 'en'];

/** Everyone in the room reads the same screen, so both languages are always visible. */
function Both({ text, className = '' }: { text: Text; className?: string }) {
  return (
    <span className={`flex flex-wrap items-baseline justify-center gap-x-[1.2em] ${className}`}>
      <span lang="ar" dir="rtl">{text.ar}</span>
      <span lang="en" dir="ltr">{text.en}</span>
    </span>
  );
}

/** Announces each new call once, one after another, in Arabic and then English. */
function useAnnouncer(data: PublicCalls | undefined) {
  const [enabled, setEnabled] = useState(false);
  const [missing, setMissing] = useState<Lang[]>([]);
  const lastId = useRef<number | null>(null);
  const queue = useRef(Promise.resolve());

  const enable = async () => {
    setEnabled(true);
    // Speaking inside the tap is what allows later announcements to play.
    const silent: Lang[] = [];
    for (const lang of LANGUAGES) {
      const outcome = await speak({ lang, text: d.audioReady[lang] });
      if (outcome !== 'done' && outcome !== 'stopped') silent.push(lang);
    }
    setMissing(silent);
  };

  useEffect(() => {
    if (!data) return;
    const next = pendingAnnouncements(data, lastId.current);
    // Tracked even while muted, so switching audio on never replays old calls.
    lastId.current = next.lastId;
    if (!enabled) return;
    for (const call of next.calls) {
      queue.current = queue.current.then(async () => {
        await chime();
        const words = callAnnouncement(call.publicVisitNumber, call.room);
        await speak([words.ar, words.en]);
      });
    }
  }, [data, enabled]);

  return { enabled, enable, missing };
}

/** One screen per hospital. /display without a code stays with the first hospital. */
export function PublicDisplay() {
  const code = (useParams().code ?? DEFAULT_HOSPITAL_CODE).toLowerCase();
  // A new key per hospital, so calls of one are never left on the screen of another.
  return <Display key={code} code={code} />;
}

function UnknownDisplay() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-6 bg-navy p-6 text-center text-white">
      <Brand light className="h-20" />
      <h1 className="text-3xl font-bold"><Both text={d.unknownTitle} /></h1>
      <p className="text-xl"><Both text={d.unknownBody} /></p>
    </main>
  );
}

function Display({ code }: { code: string }) {
  const { tr, time } = useI18n();
  const query = usePoll<PublicCalls>(['public', 'calls', code], `/public/calls/${encodeURIComponent(code)}`, { background: true });
  const { state, lastUpdate } = useConnection([query]);
  const offline = state !== 'connected';
  const now = useNow(1_000);
  const { enabled, enable, missing } = useAnnouncer(query.data);

  useEffect(() => {
    document.title = `${tr(d.title)} | ${tr(common.brand)}`;
  }, [tr]);
  useEffect(() => {
    // Keeps the monitor awake where the browser allows it.
    const wake = () => void navigator.wakeLock?.request('screen').catch(() => {});
    wake();
    document.addEventListener('visibilitychange', wake);
    return () => document.removeEventListener('visibilitychange', wake);
  }, []);

  if (query.error?.code === 'NOT_FOUND') return <UnknownDisplay />;
  const current = query.data?.current ?? null;
  const recent = query.data?.recent ?? [];
  const control = 'inline-flex h-12 items-center gap-2 rounded-lg px-4 font-semibold';
  return (
    <div className="flex min-h-dvh flex-col bg-navy text-white">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 px-[2.5vw] py-4">
        <Brand light className="h-14" />
        <p className="text-white/80">{query.data && tr(query.data.hospital)}</p>
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {enabled ? (
            <p role="status" className={control}><Volume2 aria-hidden size={20} /> {tr(d.audioOn)}</p>
          ) : (
            <button type="button" onClick={() => void enable()} className={`${control} bg-white text-navy hover:bg-surface`}>
              <Volume2 aria-hidden size={20} /> {tr(d.enableAudio)}
            </button>
          )}
          <button type="button" aria-label={tr(d.fullscreen)} title={tr(d.fullscreen)} onClick={() => void document.documentElement.requestFullscreen?.().catch(() => {})} className={`${control} hover:bg-white/10`}>
            <Maximize aria-hidden size={20} />
          </button>
          <LanguageToggle light />
          <p className="text-3xl font-bold tabular-nums">{time(new Date(now).toISOString())}</p>
        </div>
      </header>

      <div role="status">
        {offline && (
          <p className="flex items-center justify-center gap-4 bg-amber-wash px-6 py-3 text-xl font-bold text-amber-deep">
            <WifiOff aria-hidden size={28} className="shrink-0" /> <Both text={d.offline} />
          </p>
        )}
      </div>

      <main className="grid flex-1 gap-[2vw] px-[2.5vw] pb-[2vw] lg:grid-cols-[minmax(0,2.3fr)_minmax(0,1fr)]">
        <section aria-live="assertive" className="grid place-items-center rounded-3xl bg-navy-soft p-[2vw]">
          {current ? <CurrentCall key={current.id} call={current} /> : <Both text={d.noCall} className="text-[clamp(1.5rem,3vw,4rem)] font-semibold text-white/85" />}
        </section>
        <section className="rounded-3xl border border-white/20 p-[1.5vw]">
          <h2 className="mb-[1vw] text-[clamp(1.1rem,1.5vw,2rem)] font-semibold text-white/85"><Both text={d.recent} /></h2>
          <ul className="divide-y divide-white/20">
            {recent.map((call) => (
              <li key={call.id} className="flex items-center justify-between gap-4 py-[0.9vw] text-[clamp(1.5rem,2.6vw,3.5rem)] font-bold">
                <VisitNumber>{call.publicVisitNumber}</VisitNumber>
                <EarlierRoom name={call.room} />
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="space-y-1 border-t border-white/20 px-[2.5vw] py-4 text-center">
        <Both text={d.help} className="text-[clamp(1.05rem,1.5vw,2rem)] font-medium" />
        <p className="text-sm text-white/75">
          {tr(common.demoNotice)}
          {lastUpdate && !offline && ` · ${tr(common.live)} · ${tr(d.updated, { time: time(lastUpdate) })}`}
        </p>
        {missing.length > 0 && (
          <p className="text-sm font-medium text-[#ffd89b]">
            {tr(d.noVoice, { languages: missing.map((l) => tr(l === 'ar' ? d.arabic : d.english)).join('، ') })}
          </p>
        )}
      </footer>
    </div>
  );
}

function EarlierRoom({ name }: { name: Name }) {
  const { tr } = useI18n();
  const split = splitName(name);
  if (!split) return <span className="text-end text-[0.55em]">{tr(name)}</span>;
  return (
    <span className="flex items-baseline gap-3">
      <span className="text-[0.5em] font-medium text-white/80">{tr(split.label)}</span> {split.mark}
    </span>
  );
}

function CurrentCall({ call }: { call: PublicCall }) {
  const split = splitName(call.room);
  const label = split?.label ?? call.room;
  return (
    <div className="call-enter flex flex-col items-center gap-[1.5vw] text-center">
      <Both text={d.proceed} className="text-[clamp(1.3rem,2.6vw,3.4rem)] font-semibold" />
      <VisitNumber className="text-[clamp(4rem,13vw,17rem)] leading-none font-bold">{call.publicVisitNumber}</VisitNumber>
      <div className="flex items-center gap-[2.5vw] rounded-3xl bg-white px-[3vw] py-[1.5vw] text-navy">
        <span className={`flex flex-col leading-tight font-bold ${split ? 'text-[clamp(1.2rem,2.4vw,3.2rem)]' : 'gap-[0.5vw] text-[clamp(1.8rem,4vw,5.5rem)]'}`}>
          <span lang="ar">{label.ar}</span>
          <span lang="en" dir="ltr">{label.en}</span>
        </span>
        {split && <span className="text-[clamp(4rem,10vw,13rem)] leading-none font-bold text-teal-deep">{split.mark}</span>}
      </div>
    </div>
  );
}
