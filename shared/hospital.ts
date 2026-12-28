import type { LOCATION_TYPES } from './constants.ts';
import type { Name } from './naming.ts';

type Point = { x: number; y: number };
/** A place on one floor plan, such as "room-1". */
export type LocationId = string;
/** `door` is where a route starts or ends. `box` is the drawn room. */
export type HospitalLocation = {
  id: LocationId;
  type: Exclude<(typeof LOCATION_TYPES)[number], 'corridor'>;
  name: Name;
  /** Short name for the drawing, one entry per line. */
  label: { readonly ar: readonly string[]; readonly en: readonly string[] };
  /** Smaller lettering for a long name. */
  fontSize?: number;
  door: Point;
  box: Point & { width: number; height: number };
  /** Staff closed this place, so it is drawn but cannot be chosen. */
  closed?: boolean;
};
type Edge = readonly [string, string];
export type FloorPlan = {
  locations: readonly HospitalLocation[];
  /** Points in the corridors. `near` names the ones where a route can turn, so directions can say which junction. */
  corridor: Readonly<Record<string, Point & { near?: LocationId }>>;
  corridorEdges: readonly Edge[];
  /** From each door to the corridor. The entrance and exit lead straight to a junction. */
  doorEdges: readonly Edge[];
};

export const MAP_SIZE = { width: 400, height: 560 };

export const locationById = (plan: FloorPlan, id: LocationId) => plan.locations.find((l) => l.id === id)!;
export const pointOf = (plan: FloorPlan, node: string): Point => plan.corridor[node] ?? locationById(plan, node).door;
const length = (plan: FloorPlan, a: string, b: string) => Math.hypot(pointOf(plan, a).x - pointOf(plan, b).x, pointOf(plan, a).y - pointOf(plan, b).y);
export const routeLength = (plan: FloorPlan, path: string[]) => path.slice(1).reduce((sum, node, i) => sum + length(plan, path[i]!, node), 0);

/** Dijkstra's shortest path, returned as every point passed, both ends included. */
export function findRoute(plan: FloorPlan, from: LocationId, to: LocationId): string[] {
  const distance = new Map<string, number>([[from, 0]]);
  const previous = new Map<string, string>();
  const open = new Set<string>([from]);
  const done = new Set<string>();
  while (open.size > 0) {
    const node = [...open].reduce((a, b) => (distance.get(b)! < distance.get(a)! ? b : a));
    if (node === to) break;
    open.delete(node);
    done.add(node);
    for (const edge of [...plan.corridorEdges, ...plan.doorEdges]) {
      if (edge[0] !== node && edge[1] !== node) continue;
      const other = edge[0] === node ? edge[1] : edge[0];
      const candidate = distance.get(node)! + length(plan, node, other);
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

function turnAt(plan: FloorPlan, before: string, at: string, after: string): Turn {
  const [a, b, c] = [pointOf(plan, before), pointOf(plan, at), pointOf(plan, after)];
  // y grows downwards on the map, so a positive cross product is a right turn for the person walking.
  const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  return cross === 0 ? 'straight' : cross > 0 ? 'right' : 'left';
}

/** What to do at each decision point. Empty when both ends are the same place. */
export function routeSteps(plan: FloorPlan, path: string[]): RouteStep[] {
  if (path.length < 3) return [];
  const last = path.length - 1;
  const turn = (i: number) => turnAt(plan, path[i - 1]!, path[i]!, path[i + 1]!);
  const steps: RouteStep[] = [];
  const firstJunction = plan.corridor[path[1]!]?.near;
  // The entrance and exit lead straight to a junction; every other door opens directly onto a corridor.
  const turnsOutside = firstJunction === undefined && last > 2;
  steps.push({ kind: 'leave', place: path[0]!, turn: turnsOutside ? turn(1) : 'straight' });
  for (let i = 1; i < last - 1; i++) {
    const near = plan.corridor[path[i]!]!.near;
    const direction = turn(i);
    if (near && direction !== 'straight') steps.push({ kind: 'turn', near, turn: direction });
  }
  // The entrance and exit are at the end of their own corridor, so turning into it is a step of its own.
  const lastJunction = plan.corridor[path[last - 1]!]?.near;
  const finalTurn = turn(last - 1);
  if (lastJunction && finalTurn !== 'straight') steps.push({ kind: 'turn', near: lastJunction, turn: finalTurn });
  steps.push({ kind: 'arrive', place: path[last]!, turn: lastJunction ? 'straight' : finalTurn });
  return steps;
}
