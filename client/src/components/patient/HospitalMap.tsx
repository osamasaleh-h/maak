import { ArrowUp, CornerUpLeft, CornerUpRight, Flag, MapPinOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { findRoute, locationById, MAP_SIZE, pointOf, routeSteps, type FloorPlan, type LocationId, type RouteStep } from '../../../../shared/hospital.ts';
import type { PatientVisit, Place } from '../../../../shared/types.ts';
import { useDisplaySettings } from '../../hooks/useDisplaySettings.tsx';
import { useSpeech } from '../../hooks/useSpeech.ts';
import { onMap } from '../../services/hospital.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { mapText as m, routeClip, routeText, stepText } from '../../translations/map.ts';
import { SpeakButton } from '../accessibility/SpeakButton.tsx';

const svgPath = (plan: FloorPlan, nodes: readonly string[]) => nodes.map((node, i) => `${i ? 'L' : 'M'}${pointOf(plan, node).x} ${pointOf(plan, node).y}`).join('');
/** The entrance and exit are at the end of a corridor, not beside one, so theirs is drawn up to the door. */
const corridorsOf = (plan: FloorPlan) =>
  [...plan.corridorEdges, ...plan.doorEdges.filter(([place]) => place === 'entrance' || place === 'exit')].map((edge) => svgPath(plan, edge)).join('');

/** Where staff last placed the patient. Only a starting suggestion: the map cannot see where anyone is. */
function placeNow(visit: PatientVisit): Place | null {
  if (visit.status === 'in_examination') return visit.assignedRoom;
  return ['waiting', 'called'].includes(visit.status) ? visit.waitingArea : null;
}
const calledTo = (visit: PatientVisit) => (visit.status === 'called' ? visit.assignedRoom : null);

/**
 * Starts over with new suggestions when staff move or call the patient. In that case the new route is shown
 * but not read out, because the call itself is being announced at that moment.
 */
export function HospitalMap({ plan, visit, destination }: { plan: FloorPlan; visit: PatientVisit; destination?: LocationId }) {
  const place = `${visit.status}-${visit.waitingArea?.id}-${visit.assignedRoom?.id}`;
  const [openedAt] = useState(place);
  return <RouteFinder key={place} plan={plan} visit={visit} destination={place === openedAt ? destination : undefined} quiet={place !== openedAt} />;
}

function RouteFinder({ plan, visit, destination, quiet }: { plan: FloorPlan; visit: PatientVisit; destination?: LocationId; quiet: boolean }) {
  const { tr } = useI18n();
  const { settings } = useDisplaySettings();
  const { say, stop } = useSpeech();
  // Asking the way to where staff already placed you means you are somewhere else, so you choose the start.
  const [from, setFrom] = useState<LocationId | ''>(() => {
    const start = onMap(plan, placeNow(visit)) ?? '';
    return start === destination ? '' : start;
  });
  const [to, setTo] = useState<LocationId | ''>(() => destination ?? onMap(plan, calledTo(visit)) ?? '');
  const path = from && to ? findRoute(plan, from, to) : null;
  const steps = path ? routeSteps(plan, path) : [];
  // Staff can call patients to a room that was added later and is not drawn.
  const undrawn = calledTo(visit) ?? placeNow(visit);
  const notice = undrawn && !onMap(plan, undrawn) && !to ? tr(m.notOnMap, { place: tr(undrawn.name) }) : null;
  const route = from && to ? routeText(plan, from, to, tr) : null;
  const speech = route ?? notice;
  const clip = from && to ? routeClip(from, to) : undefined;

  const spoken = useRef<string | null>(quiet ? speech : null);
  useEffect(() => {
    if (!settings.voice || !speech || spoken.current === speech) return;
    spoken.current = speech;
    void say(speech, clip);
  }, [settings.voice, speech, clip, say]);
  useEffect(() => stop, [stop]);

  const pick = (choose: (id: LocationId) => void) => (id: LocationId) => {
    choose(id);
    // The drawing is above the lists, so bring the new route into view.
    window.scrollTo(0, 0);
  };

  const picker = (label: string, value: LocationId | '', choose: (id: LocationId) => void) => (
    <label className="block">
      <span className="mb-1 block font-semibold">{label}</span>
      <select value={value} onChange={(event) => pick(choose)(event.target.value)} className="min-h-14 w-full rounded-lg border-2 border-line bg-white px-3 text-lg font-medium">
        <option value="" disabled>{tr(m.choose)}</option>
        {plan.locations.filter((l) => !l.closed || l.id === value).map(({ id, name }) => <option key={id} value={id}>{tr(name)}</option>)}
      </select>
    </label>
  );

  const pickers = (
    <section key="pickers" className="card space-y-4 p-5">
      <h2 className="text-xl font-bold">{tr(path ? m.change : m.title)}</h2>
      {picker(tr(m.from), from, setFrom)}
      {picker(tr(m.to), to, setTo)}
      <p className="text-muted">{tr(m.tapHint)}</p>
    </section>
  );
  const drawing = (
    <section key="drawing" className="card p-2">
      <Drawing plan={plan} from={from} to={to} path={path} onPick={pick(setTo)} />
      <p className="flex items-center justify-center gap-2 pt-1 text-center text-sm font-medium text-amber-deep">
        <MapPinOff aria-hidden size={18} className="shrink-0" /> {tr(m.noTracking)}
      </p>
    </section>
  );

  return (
    <>
      {notice && (
        <section key="notice" role="status" className="card space-y-3 border-2 border-amber-deep p-4">
          <p className="flex gap-3 text-lg font-bold"><MapPinOff aria-hidden size={28} className="shrink-0 text-amber-deep" /> {notice}</p>
          <SpeakButton text={notice} />
        </section>
      )}
      {path ? drawing : pickers}
      {route && (
        <section key="steps" aria-live="polite" className="card space-y-4 p-5">
          <h2 className="text-xl font-bold">{tr(m.steps)}</h2>
          {steps.length === 0 ? <p className="text-lg">{tr(m.same)}</p> : (
            <ol className="space-y-3">
              {steps.map((step, i) => (
                <li key={i} className="flex items-center gap-4 text-lg font-medium">
                  <StepIcon step={step} /> <span>{stepText(plan, step, tr)}</span>
                </li>
              ))}
            </ol>
          )}
          <SpeakButton text={route} clip={clip} />
          <p className="text-muted">{tr(m.askStaff)}</p>
        </section>
      )}

      {path ? pickers : drawing}
      <p className="text-center text-sm text-muted">{tr(m.fictional)}</p>
    </>
  );
}

function StepIcon({ step }: { step: RouteStep }) {
  // Arrows show real left and right, so they are never mirrored for Arabic.
  const Icon = step.kind === 'arrive' ? Flag : step.turn === 'left' ? CornerUpLeft : step.turn === 'right' ? CornerUpRight : ArrowUp;
  return <span className={`grid size-12 shrink-0 place-items-center rounded-full text-white ${step.kind === 'arrive' ? 'bg-teal-deep' : 'bg-navy'}`}><Icon aria-hidden size={26} /></span>;
}

type DrawingProps = { plan: FloorPlan; from: LocationId | ''; to: LocationId | ''; path: string[] | null; onPick: (id: LocationId) => void };
/** Tapping a room is a shortcut. Everything it does and shows is also in the lists and written steps. */
function Drawing({ plan, from, to, path, onPick }: DrawingProps) {
  const { tr, lang } = useI18n();
  const label = from && to ? tr(m.mapLabel, { from: tr(locationById(plan, from).name), to: tr(locationById(plan, to).name) }) : tr(m.title);
  return (
    <svg viewBox={`0 0 ${MAP_SIZE.width} ${MAP_SIZE.height}`} role="img" aria-label={label} className="mx-auto max-h-[56dvh] w-full select-none">
      <path d={corridorsOf(plan)} fill="none" strokeWidth={30} strokeLinecap="square" className="stroke-line" />
      {plan.locations.map(({ id, box, label: name, fontSize = 16, closed }) => {
        const chosen = id === to ? 'fill-teal-deep stroke-teal-deep' : id === from ? 'fill-navy stroke-navy' : closed ? 'fill-surface stroke-line' : 'fill-white stroke-muted';
        const lines = name[lang];
        return (
          <g key={id} onClick={closed ? undefined : () => onPick(id)} className={closed ? '' : 'cursor-pointer'}>
            <rect {...box} rx={8} strokeWidth={1.5} className={chosen} />
            <text textAnchor="middle" direction={lang === 'ar' ? 'rtl' : 'ltr'} fontSize={fontSize} className={`font-semibold ${id === to || id === from ? 'fill-white' : closed ? 'fill-muted' : 'fill-navy'}`}>
              {lines.map((line, i) => (
                <tspan key={i} x={box.x + box.width / 2} y={box.y + box.height / 2 + fontSize / 3 + (i - (lines.length - 1) / 2) * fontSize * 1.25}>{line}</tspan>
              ))}
            </text>
          </g>
        );
      })}
      {path && path.length > 1 && (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none">
          <path d={svgPath(plan, path)} strokeWidth={11} className="stroke-white" />
          <path d={svgPath(plan, path)} strokeWidth={6} className="stroke-blue" />
          <circle cx={pointOf(plan, from).x} cy={pointOf(plan, from).y} r={8} strokeWidth={4} className="fill-white stroke-blue" />
          <circle cx={pointOf(plan, to).x} cy={pointOf(plan, to).y} r={10} strokeWidth={3} className="fill-blue stroke-white" />
        </g>
      )}
    </svg>
  );
}
