import { ArrowUp, CornerUpLeft, CornerUpRight, Flag, MapPinOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CORRIDOR_EDGES, findRoute, HOSPITAL_LOCATIONS, locationById, MAP_SIZE, pointOf, roomLocation, routeSteps, waitingAreaLocation, type LocationId, type RouteStep } from '../../../../shared/hospital.ts';
import type { PatientVisit } from '../../../../shared/types.ts';
import { useDisplaySettings } from '../../hooks/useDisplaySettings.tsx';
import { useSpeech } from '../../hooks/useSpeech.ts';
import { useI18n } from '../../translations/i18n.tsx';
import { mapText as m, routeClip, routeText, stepText } from '../../translations/map.ts';
import { SpeakButton } from '../accessibility/SpeakButton.tsx';

const svgPath = (nodes: readonly string[]) => nodes.map((node, i) => `${i ? 'L' : 'M'}${pointOf(node).x} ${pointOf(node).y}`).join('');
const corridors = [...CORRIDOR_EDGES, ['south', 'entrance'], ['north', 'exit']].map(svgPath).join('');

/** Where staff last placed the patient. Only a starting suggestion: the map cannot see where anyone is. */
function suggestedStart(visit: PatientVisit): LocationId | '' {
  if (visit.assignedRoom && visit.status === 'in_examination') return roomLocation(visit.assignedRoom);
  if (visit.waitingArea && ['waiting', 'called'].includes(visit.status)) return waitingAreaLocation(visit.waitingArea);
  return '';
}
const suggestedEnd = (visit: PatientVisit): LocationId | '' =>
  visit.status === 'called' && visit.assignedRoom ? roomLocation(visit.assignedRoom) : '';

/**
 * Starts over with new suggestions when staff move or call the patient. In that case the new route is shown
 * but not read out, because the call itself is being announced at that moment.
 */
export function HospitalMap({ visit, destination }: { visit: PatientVisit; destination?: LocationId }) {
  const place = `${visit.status}-${visit.waitingArea}-${visit.assignedRoom}`;
  const [openedAt] = useState(place);
  return <RouteFinder key={place} visit={visit} destination={place === openedAt ? destination : undefined} quiet={place !== openedAt} />;
}

function RouteFinder({ visit, destination, quiet }: { visit: PatientVisit; destination?: LocationId; quiet: boolean }) {
  const { tr } = useI18n();
  const { settings } = useDisplaySettings();
  const { say, stop } = useSpeech();
  // Asking the way to where staff already placed you means you are somewhere else, so you choose the start.
  const [from, setFrom] = useState(() => (suggestedStart(visit) === destination ? '' : suggestedStart(visit)));
  const [to, setTo] = useState(() => destination ?? suggestedEnd(visit));
  const path = from && to ? findRoute(from, to) : null;
  const steps = path ? routeSteps(path) : [];
  const speech = from && to ? routeText(from, to, tr) : null;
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
      <select value={value} onChange={(event) => pick(choose)(event.target.value as LocationId)} className="min-h-14 w-full rounded-lg border-2 border-line bg-white px-3 text-lg font-medium">
        <option value="" disabled>{tr(m.choose)}</option>
        {HOSPITAL_LOCATIONS.map(({ id, name }) => <option key={id} value={id}>{tr(name)}</option>)}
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
      <Drawing from={from} to={to} path={path} onPick={pick(setTo)} />
      <p className="flex items-center justify-center gap-2 pt-1 text-center text-sm font-medium text-amber-deep">
        <MapPinOff aria-hidden size={18} className="shrink-0" /> {tr(m.noTracking)}
      </p>
    </section>
  );

  return (
    <>
      {path ? drawing : pickers}
      {speech && (
        <section key="steps" aria-live="polite" className="card space-y-4 p-5">
          <h2 className="text-xl font-bold">{tr(m.steps)}</h2>
          {steps.length === 0 ? <p className="text-lg">{tr(m.same)}</p> : (
            <ol className="space-y-3">
              {steps.map((step, i) => (
                <li key={i} className="flex items-center gap-4 text-lg font-medium">
                  <StepIcon step={step} /> <span>{stepText(step, tr)}</span>
                </li>
              ))}
            </ol>
          )}
          <SpeakButton text={speech} clip={clip} />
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

type DrawingProps = { from: LocationId | ''; to: LocationId | ''; path: string[] | null; onPick: (id: LocationId) => void };
/** Tapping a room is a shortcut. Everything it does and shows is also in the lists and written steps. */
function Drawing({ from, to, path, onPick }: DrawingProps) {
  const { tr, lang } = useI18n();
  const label = from && to ? tr(m.mapLabel, { from: tr(locationById(from).name), to: tr(locationById(to).name) }) : tr(m.title);
  return (
    <svg viewBox={`0 0 ${MAP_SIZE.width} ${MAP_SIZE.height}`} role="img" aria-label={label} className="mx-auto max-h-[56dvh] w-full select-none">
      <path d={corridors} fill="none" strokeWidth={30} strokeLinecap="square" className="stroke-line" />
      {HOSPITAL_LOCATIONS.map(({ id, box, label: name }) => {
        const chosen = id === to ? 'fill-teal-deep stroke-teal-deep' : id === from ? 'fill-navy stroke-navy' : 'fill-white stroke-muted';
        const lines = name[lang];
        return (
          <g key={id} onClick={() => onPick(id)} className="cursor-pointer">
            <rect {...box} rx={8} strokeWidth={1.5} className={chosen} />
            <text textAnchor="middle" direction={lang === 'ar' ? 'rtl' : 'ltr'} fontSize={16} className={`font-semibold ${id === to || id === from ? 'fill-white' : 'fill-navy'}`}>
              {lines.map((line, i) => (
                <tspan key={line} x={box.x + box.width / 2} y={box.y + box.height / 2 + 5 + (i - (lines.length - 1) / 2) * 20}>{line}</tspan>
              ))}
            </text>
          </g>
        );
      })}
      {path && path.length > 1 && (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none">
          <path d={svgPath(path)} strokeWidth={11} className="stroke-white" />
          <path d={svgPath(path)} strokeWidth={6} className="stroke-blue" />
          <circle cx={pointOf(from).x} cy={pointOf(from).y} r={8} strokeWidth={4} className="fill-white stroke-blue" />
          <circle cx={pointOf(to).x} cy={pointOf(to).y} r={10} strokeWidth={3} className="fill-blue stroke-white" />
        </g>
      )}
    </svg>
  );
}
