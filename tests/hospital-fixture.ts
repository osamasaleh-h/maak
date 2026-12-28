import { DEFAULT_CONTACT, defaultPlaces, type FloorPlanId } from '../shared/floor-plans.ts';
import type { HospitalInfo, Place } from '../shared/types.ts';
import { guideOf } from '../client/src/services/hospital.ts';

/** A hospital as the server describes it, with the default places of its floor plan. No database needed. */
export function hospitalInfo(floorPlan: FloorPlanId = 'hayat', change: Partial<HospitalInfo> = {}): HospitalInfo {
  const { rooms, waitingAreas } = defaultPlaces(floorPlan);
  const open = (list: typeof rooms) => list.map((place, i) => ({ id: i + 1, active: true, ...place }));
  return { code: floorPlan, name: { ar: 'مستشفى', en: 'Hospital' }, floorPlan, rooms: open(rooms), waitingAreas: open(waitingAreas), contact: DEFAULT_CONTACT, ...change };
}
export const guide = guideOf(hospitalInfo());
const place = ({ id, mapKey, name }: Place): Place => ({ id, mapKey, name });
export const room = (number: number, info = hospitalInfo()) => place(info.rooms[number - 1]!);
export const area = (number: number, info = hospitalInfo()) => place(info.waitingAreas[number - 1]!);
