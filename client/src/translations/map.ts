import { findRoute, locationById, routeSteps, type FloorPlan, type LocationId, type RouteStep, type Turn } from '../../../shared/hospital.ts';
import type { Text } from './i18n.tsx';

export const mapText = {
  tab: { ar: 'الخريطة', en: 'Map' },
  title: { ar: 'خريطة المستشفى', en: 'Hospital map' },
  tileHint: { ar: 'كيف أصل؟', en: 'How do I get there?' },
  toRoom: { ar: 'الطريق إلى {room}', en: 'Way to {room}' },
  noTracking: {
    ar: 'الخريطة لا تتبّع موقعك. غيّر مكانك من القائمة.',
    en: 'The map does not track your location. Change your place in the list.',
  },
  change: { ar: 'تغيير الطريق', en: 'Change the route' },
  fictional: { ar: 'مخطط خيالي للعرض التجريبي', en: 'Fictional floor plan for the demonstration' },
  from: { ar: 'أين أنت الآن؟', en: 'Where are you now?' },
  to: { ar: 'إلى أين تريد الذهاب؟', en: 'Where do you want to go?' },
  choose: { ar: 'اختر مكانًا', en: 'Choose a place' },
  tapHint: { ar: 'أو اضغط على وجهتك في الخريطة.', en: 'Or tap your destination on the map.' },
  steps: { ar: 'خطوات الطريق', en: 'Directions' },
  same: { ar: 'أنت في هذا المكان بالفعل.', en: 'You are already at this place.' },
  start: { ar: 'البداية', en: 'Start' },
  end: { ar: 'الوجهة', en: 'Destination' },
  askStaff: { ar: 'إذا لم تجد المكان، اسأل أقرب موظف.', en: 'If you cannot find the place, ask the nearest staff member.' },
  notOnMap: { ar: '{place}: هذا المكان غير موجود على الخريطة. اسأل أقرب موظف عن الطريق.', en: '{place} is not on the map. Ask the nearest staff member to show you the way.' },
  mapLabel: { ar: 'خريطة الطريق من {from} إلى {to}', en: 'Map of the way from {from} to {to}' },
} satisfies Record<string, Text>;

const leave: Record<Turn, Text> = {
  straight: { ar: 'اخرج من {place} وامشِ إلى الأمام.', en: 'Leave {place} and walk straight ahead.' },
  right: { ar: 'اخرج من {place} وانعطف يمينًا.', en: 'Leave {place} and turn right.' },
  left: { ar: 'اخرج من {place} وانعطف يسارًا.', en: 'Leave {place} and turn left.' },
};
/** You walk away from an outside door, not out of it. */
const begin: Text = { ar: 'ابدأ من {place} وامشِ إلى الأمام.', en: 'Start at {place} and walk straight ahead.' };
const turn: Record<Exclude<Turn, 'straight'>, Text> = {
  right: { ar: 'عند التقاطع القريب من {place}، انعطف يمينًا.', en: 'At the junction near {place}, turn right.' },
  left: { ar: 'عند التقاطع القريب من {place}، انعطف يسارًا.', en: 'At the junction near {place}, turn left.' },
};
const arrive: Record<Turn, Text> = {
  straight: { ar: 'ستجد {place} أمامك.', en: '{place} is straight ahead.' },
  right: { ar: 'ستجد {place} على يمينك.', en: '{place} is on your right.' },
  left: { ar: 'ستجد {place} على يسارك.', en: '{place} is on your left.' },
};

type Tr = (text: Text, params?: Record<string, string | number>) => string;
export function stepText(plan: FloorPlan, step: RouteStep, tr: Tr): string {
  const place = tr(locationById(plan, step.kind === 'turn' ? step.near : step.place).name);
  if (step.kind === 'turn') return tr(turn[step.turn], { place });
  if (step.kind === 'arrive') return tr(arrive[step.turn], { place });
  const outside = step.place === 'entrance' || step.place === 'exit';
  return tr(outside ? begin : leave[step.turn], { place });
}

/** The whole route as one message, on screen and aloud. */
export function routeText(plan: FloorPlan, from: LocationId, to: LocationId, tr: Tr): string {
  const steps = routeSteps(plan, findRoute(plan, from, to));
  return steps.length ? steps.map((step) => stepText(plan, step, tr)).join(' ') : tr(mapText.same);
}

/** Recordings exist only for the routes patients are called along: a waiting area to an examination room. */
export function routeClip(from: LocationId, to: LocationId): string | undefined {
  const area = /^waiting-([ab])$/.exec(from)?.[1];
  const room = /^room-(\d)$/.exec(to)?.[1];
  return area && room ? `route-${area.toUpperCase()}-${room}` : undefined;
}
