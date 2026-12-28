import { hospitalPlan } from '../../../shared/floor-plans.ts';
import type { FloorPlan, LocationId } from '../../../shared/hospital.ts';
import type { Name } from '../../../shared/naming.ts';
import type { HospitalInfo, Place } from '../../../shared/types.ts';

/** A place patients may ask about. `id` is its place on the map, or its own key when it is not drawn there. */
export type KnownPlace = { id: LocationId; kind: 'room' | 'area' | 'other'; onMap: boolean; name: Name };
/** What the map and the ready answers need to know about the visit's hospital. */
export type Guide = { plan: FloorPlan; places: KnownPlace[]; contact: Name };

/** Where a place is drawn, or null when patients need staff to show them the way. */
export const onMap = (plan: FloorPlan, place: Pick<Place, 'mapKey'> | null): LocationId | null =>
  (place && plan.locations.some((l) => l.id === place.mapKey) ? place.mapKey : null);

export function guideOf(hospital: HospitalInfo): Guide {
  const plan = hospitalPlan(hospital);
  const undrawn = (kind: 'room' | 'area', places: HospitalInfo['rooms']): KnownPlace[] =>
    places.filter((p) => p.active && !onMap(plan, p)).map((p) => ({ id: `${kind}:${p.id}`, kind, onMap: false, name: p.name }));
  return {
    plan,
    contact: hospital.contact,
    places: [
      ...plan.locations.filter((l) => !l.closed).map(({ id, type, name }): KnownPlace => ({ id, kind: type === 'exam' ? 'room' : type === 'waiting' ? 'area' : 'other', onMap: true, name })),
      ...undrawn('room', hospital.rooms),
      ...undrawn('area', hospital.waitingAreas),
    ],
  };
}
