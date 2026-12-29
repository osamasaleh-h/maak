import { useQueryClient } from '@tanstack/react-query';
import { Accessibility, Bell, House, Map as MapIcon, MapPin, Megaphone, MessageCircleQuestionMark, QrCode, Route as RouteIcon, Settings2, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { callText } from '../../../shared/messages.ts';
import { keepTogether, splitName } from '../../../shared/naming.ts';
import type { AlertTimeline, JourneyStage, PatientNotification, PatientVisit, Place } from '../../../shared/types.ts';
import { SettingsDialog } from '../components/accessibility/SettingsDialog.tsx';
import { SimpleHome } from '../components/accessibility/SimpleHome.tsx';
import { SpeakButton } from '../components/accessibility/SpeakButton.tsx';
import { statusIcons } from '../components/common/StatusPill.tsx';
import { Brand, Button, Dialog, LanguageToggle, Loading, VisitNumber } from '../components/common/ui.tsx';
import { Assistant } from '../components/patient/Assistant.tsx';
import { ConnectionStatus } from '../components/patient/ConnectionStatus.tsx';
import { FeedbackCard } from '../components/patient/FeedbackCard.tsx';
import { ImmediateHelp, ReportArea, ReportDialog } from '../components/patient/ReportDialog.tsx';
import { UnconfirmedReport } from '../components/patient/UnconfirmedReport.tsx';
import { HospitalMap } from '../components/patient/HospitalMap.tsx';
import { MaybeOld } from '../components/patient/MaybeOld.tsx';
import { JourneySteps } from '../components/patient/JourneySteps.tsx';
import { JourneyTimeline, ReportTimeline } from '../components/patient/Timelines.tsx';
import { DisplaySettingsProvider, EASY, NORMAL, useDisplaySettings } from '../hooks/useDisplaySettings.tsx';
import { usePatientHospital } from '../hooks/useHospital.ts';
import { useConnection, usePoll } from '../hooks/usePoll.ts';
import type { LocationId } from '../../../shared/hospital.ts';
import { cancelCallAnnouncement } from '../services/speech.ts';
import { useNotificationVoice, useSpeech } from '../hooks/useSpeech.ts';
import { api, ApiError } from '../services/api.ts';
import { a11yText as a, notificationClip, placeText, statusClip, statusSpeech } from '../translations/accessibility.ts';
import { assistantText } from '../translations/assistant.ts';
import { common, errorText } from '../translations/common.ts';
import { useI18n, type Text } from '../translations/i18n.tsx';
import { mapText as m } from '../translations/map.ts';
import { patientText as p, statusGuide } from '../translations/patient.ts';

function Notice({ icon: Icon, title, body, children }: { icon: LucideIcon; title: string; body: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between bg-navy px-4 py-2"><Brand light /><LanguageToggle light /></header>
      <main className="mx-auto flex max-w-sm flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <Icon aria-hidden size={56} className="text-teal-deep" />
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-lg text-muted">{body}</p>
        {children}
      </main>
    </div>
  );
}

/** Swaps the QR token for a visit session, then removes the token from the address bar and history. */
export function PatientAccess() {
  const { token } = useParams();
  const { tr } = useI18n();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [error, setError] = useState<ApiError['code'] | null>(null);
  const started = useRef(false);

  const open = useCallback(async () => {
    setError(null);
    try {
      await api.post('/patient/access', { token });
      client.removeQueries({ queryKey: ['patient'] });
      await navigate('/patient', { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.code : 'INTERNAL');
    }
  }, [token, client, navigate]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void open();
  }, [open]);

  if (!error) return <Loading label={tr(p.opening)} />;
  const badCode = error === 'TOKEN_INVALID' || error === 'TOKEN_EXPIRED';
  return (
    <Notice icon={QrCode} title={tr(p.badCodeTitle)} body={tr(badCode ? p.badCodeBody : errorText[error])}>
      {!badCode && <Button size="lg" onClick={() => void open()}>{tr(common.retry)}</Button>}
    </Notice>
  );
}

type Tab = 'home' | 'visit' | 'map' | 'questions';
const tabs: { id: Tab; icon: LucideIcon; label: Text }[] = [
  { id: 'home', icon: House, label: p.home },
  { id: 'visit', icon: RouteIcon, label: p.myVisit },
  { id: 'map', icon: MapIcon, label: m.tab },
  { id: 'questions', icon: MessageCircleQuestionMark, label: assistantText.tab },
];

export function PatientPortal() {
  return (
    <DisplaySettingsProvider>
      <Portal />
    </DisplaySettingsProvider>
  );
}

function Portal() {
  const { tr } = useI18n();
  const { settings, update } = useDisplaySettings();
  const { say, stop } = useSpeech();
  const [adjusting, setAdjusting] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [reporting, setReporting] = useState(false);
  /** A new id opens the map afresh, with its route read out again. */
  const [mapRequest, setMapRequest] = useState<{ id: number; destination?: LocationId }>({ id: 0 });

  const visit = usePoll<PatientVisit>(['patient', 'visit'], '/patient/visit');
  const ready = Boolean(visit.data);
  const journey = usePoll<JourneyStage[]>(['patient', 'journey'], '/patient/journey', { enabled: ready });
  const reports = usePoll<AlertTimeline[]>(['patient', 'alerts'], '/patient/alerts', { enabled: ready });
  const notifications = usePoll<PatientNotification[]>(['patient', 'notifications'], '/patient/notifications', { enabled: ready });
  const { query: hospital, guide } = usePatientHospital(ready);
  const client = useQueryClient();
  const connection = useConnection([visit, ...(ready ? [journey, reports, notifications, hospital] : [])]);
  useNotificationVoice(notifications.data, settings.voice);

  if (visit.error?.code === 'UNAUTHENTICATED') {
    return <Notice icon={QrCode} title={tr(p.noAccessTitle)} body={tr(p.noAccessBody)} />;
  }
  if (!visit.data) {
    if (!visit.isError) return <Loading label={tr(p.opening)} />;
    return (
      <Notice icon={TriangleAlert} title={tr(p.badCodeTitle)} body={tr(errorText[visit.error.code])}>
        <Button size="lg" onClick={() => void visit.refetch()}>{tr(common.retry)}</Button>
      </Notice>
    );
  }

  const v = visit.data;
  const toggleEasy = () => {
    update(settings.simple ? NORMAL : EASY);
    if (settings.simple) stop();
    else void say(statusSpeech(v, tr), statusClip(v, tr));
  };
  const openTab = (next: Tab) => {
    setTab(next);
    window.scrollTo(0, 0);
  };
  const openMap = (destination?: LocationId) => {
    if (destination || (v.status === 'called' && v.assignedRoom && v.waitingArea)) cancelCallAnnouncement();
    setMapRequest((last) => ({ id: last.id + 1, destination }));
    openTab('map');
  };
  // The map and the large simple screen need the height: the route, or the place and report button, should fit on a phone.
  const compact = tab === 'map' || (tab === 'home' && settings.simple);
  const stale = connection.state !== 'connected';
  // Only while the call still applies: staff may have moved the visit on since. Only the newest call counts,
  // so after a second call the first one does not come back.
  const newestCall = v.status === 'called' ? notifications.data?.find((n) => n.type === 'called') : undefined;
  const call = newestCall?.readAt ? undefined : newestCall;
  const unread = notifications.data?.filter((n) => !n.readAt).length ?? 0;

  return (
    <div className="mx-auto min-h-dvh max-w-xl bg-surface pb-28">
      <header className="bg-navy text-white">
        <div className="flex items-center justify-between px-3 py-2">
          <Brand light className={compact ? 'h-[36px]' : undefined} />
          {compact && <h1><VisitNumber className="text-xl font-bold">{v.publicVisitNumber}</VisitNumber></h1>}
          <div className="flex items-center">
            <button type="button" aria-label={tr(a.settings)} title={tr(a.settings)} onClick={() => setAdjusting(true)} className="grid size-11 place-items-center rounded-lg hover:bg-white/10">
              <Settings2 aria-hidden size={22} />
            </button>
            <LanguageToggle light compact={compact} />
          </div>
        </div>
        {!compact && (
        <div className="flex items-end justify-between gap-4 px-5 pt-2 pb-5">
          <div>
            <p className="text-white/80">{tr(p.visitNumber)}</p>
            <h1><VisitNumber className="text-4xl font-bold">{v.publicVisitNumber}</VisitNumber></h1>
          </div>
          <p className="text-end text-sm text-white/80">{hospital.data && tr(hospital.data.name)}</p>
        </div>
        )}
        {tab !== 'map' && (
        <button type="button" aria-pressed={settings.simple} onClick={toggleEasy} className="flex min-h-14 w-full items-center justify-center gap-3 bg-teal-deep px-4 py-2 text-lg font-bold">
          <Accessibility aria-hidden size={28} className="shrink-0" /> {tr(settings.simple ? a.turnOff : a.turnOn)}
        </button>
        )}
      </header>
      <ConnectionStatus connection={connection} onRetry={() => client.refetchQueries({ queryKey: ['patient'] })} />

      <main className={compact ? 'space-y-3 p-3' : 'space-y-4 p-4'}>
        <UnconfirmedReport reports={reports.data} />
        {tab === 'home' && settings.simple ? (
          <SimpleHome stale={stale} visit={v} journey={journey.data} latest={reports.data?.[0]} onReport={() => setReporting(true)} onJourney={() => openTab('visit')} onMap={() => openMap()} onQuestions={() => openTab('questions')} />
        ) : tab === 'home' ? (
          <Home stale={stale} visit={v} journey={journey.data} latest={reports.data?.[0]} onReport={() => setReporting(true)} onMap={() => openMap()} />
        ) : tab === 'map' ? (
          <>
            {guide ? <HospitalMap key={mapRequest.id} plan={guide.plan} visit={v} destination={mapRequest.destination} /> : <Loading />}
            {v.status !== 'completed' && <ImmediateHelp />}
          </>
        ) : tab === 'questions' ? (
          <>
            {guide ? <Assistant visit={v} guide={guide} stale={stale} onMap={openMap} onReport={() => setReporting(true)} /> : <Loading />}
            {v.status !== 'completed' && <ImmediateHelp />}
          </>
        ) : (
          <MyVisit journey={journey.data} reports={reports.data} notifications={notifications.data} activeCallId={call?.id} checkedAt={notifications.dataUpdatedAt} />
        )}
        <p className="pt-2 text-center text-sm text-muted">{tr(common.demoNotice)}</p>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-xl border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
        {tabs.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => (id === 'map' ? openMap() : openTab(id))}
            className={`flex min-h-16 flex-1 flex-col items-center justify-center border-t-[3px] font-semibold ${tab === id ? 'border-teal-deep text-teal-deep' : 'border-transparent text-muted'}`}
          >
            <span className="relative">
              <Icon aria-hidden size={24} />
              {id === 'visit' && unread > 0 && (
                <span className="absolute -top-1.5 start-4 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-xs font-bold text-white tabular-nums">
                  <span aria-hidden>{unread}</span><span className="sr-only">{tr(p.unreadCount, { n: unread })}</span>
                </span>
              )}
            </span>
            {tr(label)}
          </button>
        ))}
      </nav>

      {adjusting && <SettingsDialog onClose={() => setAdjusting(false)} />}
      {reporting && <ReportDialog onClose={() => setReporting(false)} />}
      {call && <CallDialog key={call.id} call={call} room={v.assignedRoom} onMap={() => openMap()} />}
    </div>
  );
}

/** The call as the server records it: happening now, done earlier, or none. */
function CallState({ visit, journey }: { visit: PatientVisit; journey?: JourneyStage[] }) {
  const { tr, time } = useI18n();
  if (visit.status === 'completed') return null;
  const calledAt = journey?.find((stage) => stage.status === 'called' && stage.state === 'completed')?.at;
  const text = visit.status === 'called' && visit.assignedRoom ? tr(p.callNow, { room: tr(visit.assignedRoom.name) }) : calledAt ? tr(p.callDone, { time: time(calledAt) }) : tr(p.callNone);
  return <p className="flex items-center gap-2 font-medium"><Megaphone aria-hidden size={20} className="shrink-0 rtl:-scale-x-100" /> {text}</p>;
}

function Home({ stale, visit, journey, latest, onReport, onMap }: { stale: boolean; visit: PatientVisit; journey?: JourneyStage[]; latest?: AlertTimeline; onReport: () => void; onMap: () => void }) {
  const { tr } = useI18n();
  const { settings } = useDisplaySettings();
  const guide = statusGuide[visit.status];
  const Icon = statusIcons[visit.status];
  const called = visit.status === 'called';
  const done = visit.status === 'completed';
  const place = placeText(visit, tr);

  return (
    <>
      <section aria-live="polite" className={called ? 'overflow-hidden rounded-2xl bg-teal-deep text-white' : 'card overflow-hidden'}>
        {journey && <div className="border-b border-line bg-white px-2 py-3 text-navy"><JourneySteps stages={journey} iconsOnly={settings.textSize !== 'normal'} /></div>}
        <div className="flex items-start gap-3 px-4 py-3">
          <Icon aria-hidden size={32} className={`mt-1 shrink-0 ${called ? '' : 'text-teal-deep'}`} />
          <div>
            {stale && <MaybeOld />}
            <h2 className="text-2xl leading-snug font-bold">{tr(guide.title)}</h2>
            <p>{tr(guide.next)}</p>
          </div>
        </div>
        {!done && visit.status !== 'additional_tests' && (
          <div className={`flex items-center gap-3 border-t px-4 py-2.5 ${called ? 'border-white/25' : 'border-line bg-teal-wash'}`}>
            <MapPin aria-hidden size={32} strokeWidth={1.75} className={`shrink-0 ${called ? '' : 'text-teal-deep'}`} />
            <div>
              <p className={called ? 'text-white/90' : 'text-muted'}>{tr(p.yourPlace)}</p>
              <p className={place ? 'text-xl font-bold' : 'font-medium'}>{place ?? tr(p.noPlace)}</p>
            </div>
          </div>
        )}
        {called && visit.assignedRoom && (
          <div className="px-4 pb-2"><Button variant="outline" className="w-full whitespace-normal!" onClick={onMap}><MapIcon aria-hidden className="shrink-0" /> {tr(m.toRoom, { room: keepTogether(tr(visit.assignedRoom.name)) })}</Button></div>
        )}
        <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 ${called ? '' : 'border-t border-line'}`}>
          <CallState visit={visit} journey={journey} />
          <SpeakButton text={statusSpeech(visit, tr)} clip={statusClip(visit, tr)} />
        </div>
      </section>

      {!done && <><ReportArea enabled={visit.reportEnabled} onClick={onReport} /><ImmediateHelp /></>}

      {done && <FeedbackCard given={visit.feedbackGiven} />}

      {latest && (
        <section className="card p-5">
          <h2 className="mb-4 text-lg font-bold">{tr(p.latestReport)}</h2>
          <ReportTimeline report={latest} />
          <p className="mt-4 text-sm text-muted">{tr(p.reportNote)}</p>
        </section>
      )}

      {!done && (
        <details className="card p-5">
          <summary className="font-semibold">{tr(p.orderTitle)}</summary>
          <p className="mt-2 text-muted">{tr(p.orderBody)}</p>
        </details>
      )}
    </>
  );
}

type MyVisitProps = { journey?: JourneyStage[]; reports?: AlertTimeline[]; notifications?: PatientNotification[]; activeCallId?: number; checkedAt: number };
function MyVisit({ journey, reports, notifications, activeCallId, checkedAt }: MyVisitProps) {
  const { tr, lang, time } = useI18n();
  const client = useQueryClient();
  // Seeing the list marks it read. Items keep their "new" label until the patient leaves this tab.
  const [seenAsNew] = useState(() => new Set<number>());
  notifications?.forEach((n) => { if (!n.readAt) seenAsNew.add(n.id); });
  // The list is below the long journey, so something new moves it to the top for this visit to the tab.
  const [listFirst] = useState(() => notifications?.some((n) => !n.readAt) ?? false);
  const [newestItem, setNewestItem] = useState<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    if (!newestItem) return;
    // The bottom margin is the navigation bar.
    const observer = new IntersectionObserver(([entry]) => setInView(entry!.isIntersecting), { threshold: 0.6, rootMargin: '0px 0px -80px 0px' });
    observer.observe(newestItem);
    return () => observer.disconnect();
  }, [newestItem]);
  // The call window covers the list, so nothing counts as seen behind it.
  const newestUnread = inView && activeCallId === undefined ? notifications?.find((n) => !n.readAt)?.id : undefined;
  useEffect(() => {
    if (newestUnread === undefined) return;
    // A failure needs no message: `checkedAt` changes with the next refresh, which tries again.
    void api.patch('/patient/notifications/read', { upToId: newestUnread })
      .then(() => client.invalidateQueries({ queryKey: ['patient', 'notifications'] }), () => {});
  }, [newestUnread, checkedAt, client]);
  if (!journey || !reports || !notifications) return <Loading />;
  const stages = (
    <section key="journey" className="card p-5">
      <h2 className="text-lg font-bold">{tr(p.journey)}</h2>
      <p className="mb-5 text-muted">{tr(p.journeyNote)}</p>
      <JourneyTimeline stages={journey} />
    </section>
  );
  return (
    <>
      {!listFirst && stages}
      <section key="notifications" className="card p-5">
        <h2 className="mb-3 text-lg font-bold">{tr(p.notifications)}</h2>
        {notifications.length === 0 ? (
          <p className="text-muted">{tr(p.noNotifications)}</p>
        ) : (
          <ul className="divide-y divide-line">
            {notifications.map((n, i) => (
              <li key={n.id} ref={i === 0 ? setNewestItem : undefined} className="flex gap-3 py-3">
                <Bell aria-hidden size={20} className="mt-1 shrink-0 text-teal-deep" />
                <div>
                  {seenAsNew.has(n.id) && <p className="mb-0.5 inline-block rounded bg-teal-deep px-2 text-sm font-bold text-white">{tr(p.isNew)}</p>}
                  <p className={seenAsNew.has(n.id) ? 'font-bold' : 'font-medium'}>{lang === 'ar' ? n.messageAr : n.messageEn}</p>
                  <p className="text-sm text-muted">{time(n.createdAt)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {listFirst && stages}
      {reports.map((report) => (
        <section key={report.id} className="card p-5">
          <h2 className="mb-4 text-lg font-bold">{tr(p.reports)} · {time(report.submittedAt)}</h2>
          <ReportTimeline report={report} />
        </section>
      ))}
    </>
  );
}

function CallDialog({ call, room, onMap }: { call: PatientNotification; room: Place | null; onMap: () => void }) {
  const { tr, lang } = useI18n();
  const client = useQueryClient();
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    navigator.vibrate?.([300, 150, 300]);
  }, []);
  if (closed) return null;
  // The room's name now, like the rest of the page and the display. The notification list keeps what was sent.
  const message = room ? callText(room.name)[lang] : lang === 'ar' ? call.messageAr : call.messageEn;
  const mark = room && splitName(room.name)?.mark;
  const close = () => {
    setClosed(true);
    void api.patch(`/patient/notifications/${call.id}/read`).catch(() => {}).then(() => client.invalidateQueries({ queryKey: ['patient', 'notifications'] }));
  };
  return (
    <Dialog title={tr(p.calledTitle)} onClose={close}>
      <div role="alert" className="flex flex-col items-center gap-3 py-2 text-center">
        <Megaphone aria-hidden size={56} className="text-teal-deep rtl:-scale-x-100" />
        {mark && <p className="text-8xl leading-none font-bold">{mark}</p>}
        <p className="text-2xl font-bold">{message}</p>
        <SpeakButton text={message} clip={notificationClip('called', message)} />
      </div>
      {room && (
        <Button size="lg" variant="teal" className="mt-5 w-full whitespace-normal!" onClick={() => { close(); onMap(); }}>
          <MapIcon aria-hidden className="shrink-0" /> {tr(m.toRoom, { room: keepTogether(tr(room.name)) })}
        </Button>
      )}
      <Button size="lg" variant="outline" className="mt-3 w-full" onClick={close}>{tr(p.onMyWay)}</Button>
    </Dialog>
  );
}
