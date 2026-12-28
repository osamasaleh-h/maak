import { describe, expect, it } from 'vitest';
import { EXAM_ROOMS, WAITING_AREAS } from '../shared/constants.ts';
import { CORRIDOR_EDGES, findRoute, HOSPITAL_LOCATIONS, locationById, MAP_SIZE, pointOf, roomLocation, routeLength, routeSteps, waitingAreaLocation, type LocationId, type Turn } from '../shared/hospital.ts';
import type { Lang, Text } from '../client/src/translations/i18n.tsx';
import { stepText } from '../client/src/translations/map.ts';

const trFor = (lang: Lang) => (text: Text, params?: Record<string, string | number>) => text[lang].replace(/\{(\w+)\}/g, (_, k: string) => String(params?.[k]));
const ids = HOSPITAL_LOCATIONS.map((l) => l.id);
const pairs = ids.flatMap((from) => ids.filter((to) => to !== from).map((to) => [from, to] as const));
const words = (from: LocationId, to: LocationId, lang: Lang = 'en') => routeSteps(findRoute(from, to)).map((s) => stepText(s, trFor(lang)));

/** Every way through the building without visiting a point twice, to check the shortest one independently. */
function shortestByTryingEverything(from: string, to: string): number {
  const doorEdges = ids.map((id) => [id, findRoute(id, id === 'entrance' ? 'exit' : 'entrance')[1]!] as const);
  const edges = [...CORRIDOR_EDGES, ...doorEdges];
  let best = Infinity;
  const walk = (path: string[]) => {
    const node = path.at(-1)!;
    if (node === to) return void (best = Math.min(best, routeLength(path)));
    for (const [a, b] of edges) {
      const other = a === node ? b : b === node ? a : null;
      if (other && !path.includes(other)) walk([...path, other]);
    }
  };
  walk([from]);
  return best;
}

describe('hospital map', () => {
  it('has 12 named locations inside the drawing, including every waiting area and room staff can assign', () => {
    expect(new Set(ids).size).toBe(12);
    for (const { door, box, name } of HOSPITAL_LOCATIONS) {
      expect(name.ar && name.en).toBeTruthy();
      expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= MAP_SIZE.width && box.y + box.height <= MAP_SIZE.height).toBe(true);
      expect(door.x > 0 && door.y > 0).toBe(true);
    }
    for (const area of WAITING_AREAS) expect(ids).toContain(waitingAreaLocation(area));
    for (const room of EXAM_ROOMS) expect(ids).toContain(roomLocation(room));
  });

  it.each(pairs)('gives a complete shortest route from %s to %s', (from, to) => {
    const path = findRoute(from, to);
    expect([path[0], path.at(-1)]).toEqual([from, to]);
    expect(new Set(path).size).toBe(path.length);
    // Never cuts through another room, and every part runs along a corridor or through a door.
    expect(path.slice(1, -1).filter((node) => ids.includes(node as LocationId))).toEqual([]);
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [pointOf(path[i - 1]!), pointOf(path[i]!)];
      expect(a.x === b.x || a.y === b.y).toBe(true);
    }
    expect(routeLength(path)).toBeCloseTo(shortestByTryingEverything(from, to));
    expect(routeLength(path)).toBeCloseTo(routeLength(findRoute(to, from)));

    const steps = routeSteps(path);
    expect(steps[0]).toMatchObject({ kind: 'leave', place: from });
    expect(steps.at(-1)).toMatchObject({ kind: 'arrive', place: to });
    // Following only the written turns, starting from the door, must lead to the destination.
    expect(reaches(from, to, steps.map((s) => s.turn), steps.slice(1, -1).map((s) => pointOfJunction(s)))).toBe(true);
    for (const lang of ['ar', 'en'] as const) {
      const text = steps.map((s) => stepText(s, trFor(lang)));
      expect(text.join(' ')).not.toMatch(/undefined|\{/);
      expect(text[0]).toContain(locationById(from).name[lang]);
      expect(text.at(-1)).toContain(locationById(to).name[lang]);
    }
  });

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
    expect(routeSteps(findRoute('exit', 'exit'))).toEqual([]);
  });
});

const near: Partial<Record<LocationId, string>> = {
  restrooms: 'south-west', reception: 'south', laboratory: 'south-east', 'room-1': 'north-west', 'room-2': 'north', radiology: 'north-east',
};
const pointOfJunction = (step: ReturnType<typeof routeSteps>[number]) => (step.kind === 'turn' ? near[step.near]! : '');

/** Walks like a person: keep going straight until the named junction, turn, and finally look to the side named. */
function reaches(from: LocationId, to: LocationId, turns: Turn[], junctions: string[]): boolean {
  const rotate = ([x, y]: [number, number], turn: Turn): [number, number] => (turn === 'straight' ? [x, y] : turn === 'right' ? [-y, x] : [y, -x]);
  const ahead = (at: { x: number; y: number }, [dx, dy]: [number, number], target: { x: number; y: number }) =>
    (target.x - at.x) * dy === (target.y - at.y) * dx && (target.x - at.x) * dx + (target.y - at.y) * dy > 0;
  const { door, box } = locationById(from);
  // Facing out of the room: away from its centre.
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  let facing: [number, number] = from.startsWith('waiting') ? [Math.sign(door.x - centre.x), 0] : [0, Math.sign(door.y - centre.y)];
  let at = from === 'entrance' || from === 'exit' ? door : pointOf(findRoute(from, from === 'waiting-a' ? 'waiting-b' : 'waiting-a')[1]!);
  facing = rotate(facing, turns[0]!);
  junctions.forEach((junction, i) => {
    const target = pointOf(junction);
    if (!ahead(at, facing, target)) throw new Error(`${junction} is not ahead`);
    at = target;
    facing = rotate(facing, turns[i + 1]!);
  });
  const { door: end } = locationById(to);
  if (turns.at(-1) === 'straight') return ahead(at, facing, end);
  // The corridor point beside the door is further ahead, and the door is just off the corridor on the named side.
  const beside = { x: facing[0] ? end.x : at.x, y: facing[1] ? end.y : at.y };
  return ahead(at, facing, beside) && ahead(beside, rotate(facing, turns.at(-1)!), end) && Math.hypot(beside.x - end.x, beside.y - end.y) <= 40;
}
