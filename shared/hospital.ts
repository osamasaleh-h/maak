import type { LOCATION_TYPES, WaitingArea } from './constants.ts';

type Name = { readonly ar: string; readonly en: string };
type Point = { x: number; y: number };
export type LocationId =
  | 'entrance' | 'reception' | 'assessment' | 'waiting-a' | 'waiting-b' | 'room-1' | 'room-2' | 'room-3'
  | 'radiology' | 'laboratory' | 'restrooms' | 'exit';
/** `door` is where a route starts or ends. `box` is the drawn room; the two outside doors have none. */
export type HospitalLocation = {
  id: LocationId;
  type: Exclude<(typeof LOCATION_TYPES)[number], 'corridor'>;
  name: Name;
  /** Short name for the drawing, one entry per line. */
  label: { readonly ar: readonly string[]; readonly en: readonly string[] };
  door: Point;
  box: Point & { width: number; height: number };
};

/** A fictional floor plan, drawn for a 400 × 560 view. It describes no real hospital. */
export const MAP_SIZE = { width: 400, height: 560 };
export const HOSPITAL_LOCATIONS: HospitalLocation[] = [
  { id: 'entrance', type: 'entrance', name: { ar: 'المدخل الرئيسي', en: 'Main Entrance' }, label: { ar: ['المدخل'], en: ['Entrance'] }, door: { x: 200, y: 500 }, box: { x: 150, y: 514, width: 100, height: 38 } },
  { id: 'reception', type: 'reception', name: { ar: 'الاستقبال', en: 'Reception' }, label: { ar: ['الاستقبال'], en: ['Reception'] }, door: { x: 140, y: 414 }, box: { x: 100, y: 398, width: 80, height: 100 } },
  { id: 'assessment', type: 'assessment', name: { ar: 'غرفة التقييم الأولي', en: 'Initial Assessment Room' }, label: { ar: ['التقييم', 'الأولي'], en: ['Initial', 'assessment'] }, door: { x: 260, y: 414 }, box: { x: 220, y: 398, width: 80, height: 100 } },
  { id: 'waiting-a', type: 'waiting', name: { ar: 'منطقة الانتظار A', en: 'Waiting Area A' }, label: { ar: ['منطقة', 'الانتظار A'], en: ['Waiting', 'Area A'] }, door: { x: 166, y: 280 }, box: { x: 50, y: 200, width: 130, height: 160 } },
  { id: 'waiting-b', type: 'waiting', name: { ar: 'منطقة الانتظار B', en: 'Waiting Area B' }, label: { ar: ['منطقة', 'الانتظار B'], en: ['Waiting', 'Area B'] }, door: { x: 234, y: 280 }, box: { x: 220, y: 200, width: 130, height: 160 } },
  { id: 'room-1', type: 'exam', name: { ar: 'غرفة الفحص 1', en: 'Examination Room 1' }, label: { ar: ['غرفة', 'الفحص 1'], en: ['Exam', 'Room 1'] }, door: { x: 56, y: 146 }, box: { x: 14, y: 62, width: 84, height: 100 } },
  { id: 'room-2', type: 'exam', name: { ar: 'غرفة الفحص 2', en: 'Examination Room 2' }, label: { ar: ['غرفة', 'الفحص 2'], en: ['Exam', 'Room 2'] }, door: { x: 140, y: 146 }, box: { x: 100, y: 62, width: 80, height: 100 } },
  { id: 'room-3', type: 'exam', name: { ar: 'غرفة الفحص 3', en: 'Examination Room 3' }, label: { ar: ['غرفة', 'الفحص 3'], en: ['Exam', 'Room 3'] }, door: { x: 260, y: 146 }, box: { x: 220, y: 62, width: 80, height: 100 } },
  { id: 'radiology', type: 'department', name: { ar: 'قسم الأشعة', en: 'Radiology' }, label: { ar: ['الأشعة'], en: ['Radiology'] }, door: { x: 344, y: 146 }, box: { x: 302, y: 62, width: 84, height: 100 } },
  { id: 'laboratory', type: 'department', name: { ar: 'المختبر', en: 'Laboratory' }, label: { ar: ['المختبر'], en: ['Laboratory'] }, door: { x: 344, y: 414 }, box: { x: 302, y: 398, width: 84, height: 100 } },
  { id: 'restrooms', type: 'restroom', name: { ar: 'دورات المياه', en: 'Restrooms' }, label: { ar: ['دورات', 'المياه'], en: ['Restrooms'] }, door: { x: 56, y: 414 }, box: { x: 14, y: 398, width: 84, height: 100 } },
  { id: 'exit', type: 'exit', name: { ar: 'المخرج', en: 'Exit' }, label: { ar: ['المخرج'], en: ['Exit'] }, door: { x: 200, y: 60 }, box: { x: 150, y: 8, width: 100, height: 38 } },
];

export const locationById = (id: LocationId) => HOSPITAL_LOCATIONS.find((l) => l.id === id)!;
export const waitingAreaLocation = (area: WaitingArea): LocationId => (area === 'A' ? 'waiting-a' : 'waiting-b');
export const roomLocation = (room: number) => `room-${room}` as LocationId;

/** Points in the corridors. `near` names the ones where a route can turn, so directions can say which junction. */
const CORRIDOR: Record<string, Point & { near?: LocationId }> = {
  'south-west': { x: 30, y: 380, near: 'restrooms' },
  's-restrooms': { x: 56, y: 380 },
  's-reception': { x: 140, y: 380 },
  'south': { x: 200, y: 380, near: 'reception' },
  's-assessment': { x: 260, y: 380 },
  's-laboratory': { x: 344, y: 380 },
  'south-east': { x: 370, y: 380, near: 'laboratory' },
  'middle': { x: 200, y: 280 },
  'north-west': { x: 30, y: 180, near: 'room-1' },
  'n-room-1': { x: 56, y: 180 },
  'n-room-2': { x: 140, y: 180 },
  'north': { x: 200, y: 180, near: 'room-2' },
  'n-room-3': { x: 260, y: 180 },
  'n-radiology': { x: 344, y: 180 },
  'north-east': { x: 370, y: 180, near: 'radiology' },
};
export const CORRIDOR_EDGES: readonly (readonly [string, string])[] = [
  ['south-west', 's-restrooms'], ['s-restrooms', 's-reception'], ['s-reception', 'south'], ['south', 's-assessment'], ['s-assessment', 's-laboratory'], ['s-laboratory', 'south-east'],
  ['north-west', 'n-room-1'], ['n-room-1', 'n-room-2'], ['n-room-2', 'north'], ['north', 'n-room-3'], ['n-room-3', 'n-radiology'], ['n-radiology', 'north-east'],
  ['south', 'middle'], ['middle', 'north'], ['south-west', 'north-west'], ['south-east', 'north-east'],
];
const DOOR_EDGES: readonly (readonly [LocationId, string])[] = [
  ['entrance', 'south'], ['exit', 'north'], ['waiting-a', 'middle'], ['waiting-b', 'middle'],
  ['restrooms', 's-restrooms'], ['reception', 's-reception'], ['assessment', 's-assessment'], ['laboratory', 's-laboratory'],
  ['room-1', 'n-room-1'], ['room-2', 'n-room-2'], ['room-3', 'n-room-3'], ['radiology', 'n-radiology'],
];
const EDGES = [...CORRIDOR_EDGES, ...DOOR_EDGES];

export const pointOf = (node: string): Point => CORRIDOR[node] ?? locationById(node as LocationId).door;
const length = (a: string, b: string) => Math.hypot(pointOf(a).x - pointOf(b).x, pointOf(a).y - pointOf(b).y);
export const routeLength = (path: string[]) => path.slice(1).reduce((sum, node, i) => sum + length(path[i]!, node), 0);

/** Dijkstra's shortest path, returned as every point passed, both ends included. */
export function findRoute(from: LocationId, to: LocationId): string[] {
  const distance = new Map<string, number>([[from, 0]]);
  const previous = new Map<string, string>();
  const open = new Set<string>([from]);
  const done = new Set<string>();
  while (open.size > 0) {
    const node = [...open].reduce((a, b) => (distance.get(b)! < distance.get(a)! ? b : a));
    if (node === to) break;
    open.delete(node);
    done.add(node);
    for (const edge of EDGES) {
      if (edge[0] !== node && edge[1] !== node) continue;
      const other = edge[0] === node ? edge[1] : edge[0];
      const candidate = distance.get(node)! + length(node, other);
      if (done.has(other) || candidate >= (distance.get(other) ?? Infinity)) continue;
      distance.set(other, candidate);
      previous.set(other, node);
      open.add(other);
    }
  }
  const path: string[] = [to];
  while (path[0] !== from) {
    const before = previous.get(path[0]!);
    if (!before) throw new Error(`No route from ${from} to ${to}`);
    path.unshift(before);
  }
  return path;
}

export type Turn = 'left' | 'right' | 'straight';
export type RouteStep =
  | { kind: 'leave'; place: LocationId; turn: Turn }
  | { kind: 'turn'; near: LocationId; turn: Exclude<Turn, 'straight'> }
  | { kind: 'arrive'; place: LocationId; turn: Turn };

function turnAt(before: string, at: string, after: string): Turn {
  const [a, b, c] = [pointOf(before), pointOf(at), pointOf(after)];
  // y grows downwards on the map, so a positive cross product is a right turn for the person walking.
  const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  return cross === 0 ? 'straight' : cross > 0 ? 'right' : 'left';
}

/** What to do at each decision point. Empty when both ends are the same place. */
export function routeSteps(path: string[]): RouteStep[] {
  if (path.length < 3) return [];
  const last = path.length - 1;
  const turn = (i: number) => turnAt(path[i - 1]!, path[i]!, path[i + 1]!);
  const steps: RouteStep[] = [];
  const firstJunction = CORRIDOR[path[1]!]?.near;
  // The entrance and exit lead straight to a junction; every other door opens directly onto a corridor.
  const turnsOutside = firstJunction === undefined && last > 2;
  steps.push({ kind: 'leave', place: path[0] as LocationId, turn: turnsOutside ? turn(1) : 'straight' });
  for (let i = 1; i < last - 1; i++) {
    const near = CORRIDOR[path[i]!]!.near;
    const direction = turn(i);
    if (near && direction !== 'straight') steps.push({ kind: 'turn', near, turn: direction });
  }
  // The entrance and exit are at the end of their own corridor, so turning into it is a step of its own.
  const lastJunction = CORRIDOR[path[last - 1]!]?.near;
  const finalTurn = turn(last - 1);
  if (lastJunction && finalTurn !== 'straight') steps.push({ kind: 'turn', near: lastJunction, turn: finalTurn });
  steps.push({ kind: 'arrive', place: path[last] as LocationId, turn: lastJunction ? 'straight' : finalTurn });
  return steps;
}
