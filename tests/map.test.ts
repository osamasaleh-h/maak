import { describe, expect, it } from 'vitest';
import { defaultPlaces, FLOOR_PLAN_IDS, FLOOR_PLANS, hospitalPlan } from '../shared/floor-plans.ts';
import { findRoute, locationById, MAP_SIZE, pointOf, routeLength, routeSteps, type FloorPlan, type LocationId, type Turn } from '../shared/hospital.ts';
import type { Lang, Text } from '../client/src/translations/i18n.tsx';
import { stepText } from '../client/src/translations/map.ts';
import { hospitalInfo } from './hospital-fixture.ts';

const trFor = (lang: Lang) => (text: Text, params?: Record<string, string | number>) => text[lang].replace(/\{(\w+)\}/g, (_, k: string) => String(params?.[k]));
const { hayat } = FLOOR_PLANS;
const idsOf = (plan: FloorPlan) => plan.locations.map((l) => l.id);
const pairsOf = (plan: FloorPlan) => idsOf(plan).flatMap((from) => idsOf(plan).filter((to) => to !== from).map((to) => [from, to] as const));
const words = (from: LocationId, to: LocationId, lang: Lang = 'en') => routeSteps(hayat, findRoute(hayat, from, to)).map((s) => stepText(hayat, s, trFor(lang)));

/** Every way through the building without visiting a point twice, to check the shortest one independently. */
function shortestByTryingEverything(plan: FloorPlan, from: string, to: string): number {
  const doorEdges = idsOf(plan).map((id) => [id, findRoute(plan, id, id === 'entrance' ? 'exit' : 'entrance')[1]!] as const);
  const edges = [...plan.corridorEdges, ...doorEdges];
  let best = Infinity;
  const walk = (path: string[]) => {
    const node = path.at(-1)!;
    if (node === to) return void (best = Math.min(best, routeLength(plan, path)));
    for (const [a, b] of edges) {
      const other = a === node ? b : b === node ? a : null;
      if (other && !path.includes(other)) walk([...path, other]);
    }
  };
  walk([from]);
  return best;
}

describe.each(FLOOR_PLAN_IDS)('floor plan %s', (planId) => {
  const plan: FloorPlan = FLOOR_PLANS[planId];
  const ids = idsOf(plan);
  it('has named locations inside the drawing that do not cover each other, including every default place', () => {
    expect(new Set(ids).size).toBe(planId === 'hayat' ? 12 : 10);
    for (const a of plan.locations) for (const b of plan.locations) {
      const apart = a.box.x + a.box.width <= b.box.x || b.box.x + b.box.width <= a.box.x || a.box.y + a.box.height <= b.box.y || b.box.y + b.box.height <= a.box.y;
      expect([a.id, b.id, a === b || apart]).toEqual([a.id, b.id, true]);
    }
    for (const { door, box, name } of plan.locations) {
      expect(name.ar && name.en).toBeTruthy();
      expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= MAP_SIZE.width && box.y + box.height <= MAP_SIZE.height).toBe(true);
      expect(door.x > 0 && door.y > 0).toBe(true);
    }
    const { rooms, waitingAreas } = defaultPlaces(planId);
    expect(rooms.length).toBe(3);
    expect(waitingAreas.length).toBe(planId === 'hayat' ? 2 : 1);
  });

  it.each(pairsOf(plan))('gives a complete shortest route from %s to %s', (from, to) => {
    const path = findRoute(plan, from, to);
    expect([path[0], path.at(-1)]).toEqual([from, to]);
    expect(new Set(path).size).toBe(path.length);
    // Never cuts through another room, and every part runs along a corridor or through a door.
    expect(path.slice(1, -1).filter((node) => ids.includes(node))).toEqual([]);
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [pointOf(plan, path[i - 1]!), pointOf(plan, path[i]!)];
      expect(a.x === b.x || a.y === b.y).toBe(true);
    }
    expect(routeLength(plan, path)).toBeCloseTo(shortestByTryingEverything(plan, from, to));
    expect(routeLength(plan, path)).toBeCloseTo(routeLength(plan, findRoute(plan, to, from)));

    const steps = routeSteps(plan, path);
    expect(steps[0]).toMatchObject({ kind: 'leave', place: from });
    expect(steps.at(-1)).toMatchObject({ kind: 'arrive', place: to });
    // Following only the written turns, starting from the door, must lead to the destination.
    expect(reaches(plan, from, to, steps.map((s) => s.turn), steps.slice(1, -1).map((s) => pointOfJunction(plan, s)))).toBe(true);
    for (const lang of ['ar', 'en'] as const) {
      const text = steps.map((s) => stepText(plan, s, trFor(lang)));
      expect(text.join(' ')).not.toMatch(/undefined|\{/);
      expect(text[0]).toContain(locationById(plan, from).name[lang]);
      expect(text.at(-1)).toContain(locationById(plan, to).name[lang]);
    }
  });

});

describe('directions', () => {
  it('writes directions a person can follow', () => {
    expect(words('waiting-a', 'room-3')).toEqual([
      'Leave Waiting Area A and turn left.',
      'At the junction near Examination Room 2, turn right.',
      'Examination Room 3 is on your left.',
    ]);
    expect(words('waiting-b', 'room-3', 'ar')).toEqual([
      'اخرج من منطقة الانتظار B وانعطف يمينًا.',
      'عند التقاطع القريب من غرفة الفحص 2، انعطف يمينًا.',
      'ستجد غرفة الفحص 3 على يسارك.',
    ]);
    expect(words('laboratory', 'entrance')).toEqual(['Leave Laboratory and turn left.', 'At the junction near Reception, turn left.', 'Main Entrance is straight ahead.']);
    expect(words('entrance', 'exit')).toEqual(['Start at Main Entrance and walk straight ahead.', 'Exit is straight ahead.']);
    expect(words('restrooms', 'room-1')).toEqual([
      'Leave Restrooms and turn left.',
      'At the junction near Restrooms, turn right.',
      'At the junction near Examination Room 1, turn right.',
      'Examination Room 1 is on your left.',
    ]);
  });

  it('gives no steps when the start is the destination', () => {
    expect(routeSteps(hayat, findRoute(hayat, 'exit', 'exit'))).toEqual([]);
  });
});

const pointOfJunction = (plan: FloorPlan, step: ReturnType<typeof routeSteps>[number]) =>
  (step.kind === 'turn' ? Object.keys(plan.corridor).find((node) => plan.corridor[node]!.near === step.near)! : '');

/** Walks like a person: keep going straight until the named junction, turn, and finally look to the side named. */
function reaches(plan: FloorPlan, from: LocationId, to: LocationId, turns: Turn[], junctions: string[]): boolean {
  const rotate = ([x, y]: [number, number], turn: Turn): [number, number] => (turn === 'straight' ? [x, y] : turn === 'right' ? [-y, x] : [y, -x]);
  const ahead = (at: { x: number; y: number }, [dx, dy]: [number, number], target: { x: number; y: number }) =>
    (target.x - at.x) * dy === (target.y - at.y) * dx && (target.x - at.x) * dx + (target.y - at.y) * dy > 0;
  const { door, box } = locationById(plan, from);
  const corridor = pointOf(plan, findRoute(plan, from, to)[1]!);
  // Straight out of the door, which must lead away from the room.
  let facing: [number, number] = [Math.sign(corridor.x - door.x), Math.sign(corridor.y - door.y)];
  const inside = corridor.x > box.x && corridor.x < box.x + box.width && corridor.y > box.y && corridor.y < box.y + box.height;
  if (inside || (facing[0] !== 0 && facing[1] !== 0)) throw new Error(`${from} has no straight way out`);
  let at = from === 'entrance' || from === 'exit' ? door : corridor;
  facing = rotate(facing, turns[0]!);
  junctions.forEach((junction, i) => {
    const target = pointOf(plan, junction);
    if (!ahead(at, facing, target)) throw new Error(`${junction} is not ahead`);
    at = target;
    facing = rotate(facing, turns[i + 1]!);
  });
  const { door: end } = locationById(plan, to);
  if (turns.at(-1) === 'straight') return ahead(at, facing, end);
  // The corridor point beside the door is further ahead, and the door is just off the corridor on the named side.
  const beside = { x: facing[0] ? end.x : at.x, y: facing[1] ? end.y : at.y };
  return ahead(at, facing, beside) && ahead(beside, rotate(facing, turns.at(-1)!), end) && Math.hypot(beside.x - end.x, beside.y - end.y) <= 40;
}

describe('names from the hospital settings', () => {
  const info = hospitalInfo();
  it('shows a new room name on the drawing and in the directions, and leaves the shared plan unchanged', () => {
    const name = { ar: 'غرفة العزل والملاحظة', en: 'Isolation and Observation Room' };
    const plan = hospitalPlan({ ...info, rooms: info.rooms.map((r) => (r.mapKey === 'room-3' ? { ...r, name } : r)) });
    const renamed = locationById(plan, 'room-3');
    expect(renamed.name).toEqual(name);
    expect(renamed.label.en.join(' ')).toBe(name.en);
    expect(renamed.label.en.every((line) => line.length * 0.6 * renamed.fontSize! <= renamed.box.width)).toBe(true);
    const text = routeSteps(plan, findRoute(plan, 'waiting-a', 'room-3')).map((s) => stepText(plan, s, trFor('en'))).join(' ');
    expect(text).toContain('Isolation and Observation Room is on your left.');
    expect(text).not.toContain('Examination Room 3');
    expect(locationById(hayat, 'room-3').name.en).toBe('Examination Room 3');
  });

  it('marks a closed room, and keeps it as a landmark', () => {
    const plan = hospitalPlan({ ...info, rooms: info.rooms.map((r) => ({ ...r, active: r.mapKey !== 'room-2' })) });
    expect(plan.locations.filter((l) => l.closed).map((l) => l.id)).toEqual(['room-2']);
    expect(findRoute(plan, 'waiting-a', 'room-3')).toEqual(findRoute(hayat, 'waiting-a', 'room-3'));
  });
});
