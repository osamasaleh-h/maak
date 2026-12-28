import type { FloorPlan, HospitalLocation } from './hospital.ts';
import type { Name } from './naming.ts';

/**
 * Fictional floor plans, each drawn for a 400 × 560 view. They describe no real hospital.
 * Waiting areas and examination rooms are the default places of a hospital that uses the plan; staff can
 * rename them, and the names shown come from the database.
 */
const hayat: FloorPlan = {
  locations: [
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
  ],
  corridor: {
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
  },
  corridorEdges: [
    ['south-west', 's-restrooms'], ['s-restrooms', 's-reception'], ['s-reception', 'south'], ['south', 's-assessment'], ['s-assessment', 's-laboratory'], ['s-laboratory', 'south-east'],
    ['north-west', 'n-room-1'], ['n-room-1', 'n-room-2'], ['n-room-2', 'north'], ['north', 'n-room-3'], ['n-room-3', 'n-radiology'], ['n-radiology', 'north-east'],
    ['south', 'middle'], ['middle', 'north'], ['south-west', 'north-west'], ['south-east', 'north-east'],
  ],
  doorEdges: [
    ['entrance', 'south'], ['exit', 'north'], ['waiting-a', 'middle'], ['waiting-b', 'middle'],
    ['restrooms', 's-restrooms'], ['reception', 's-reception'], ['assessment', 's-assessment'], ['laboratory', 's-laboratory'],
    ['room-1', 'n-room-1'], ['room-2', 'n-room-2'], ['room-3', 'n-room-3'], ['radiology', 'n-radiology'],
  ],
};

const noor: FloorPlan = {
  locations: [
    { id: 'entrance', type: 'entrance', name: { ar: 'المدخل الرئيسي', en: 'Main Entrance' }, label: { ar: ['المدخل'], en: ['Entrance'] }, door: { x: 60, y: 500 }, box: { x: 10, y: 514, width: 100, height: 38 } },
    { id: 'reception', type: 'reception', name: { ar: 'الاستقبال', en: 'Reception' }, label: { ar: ['الاستقبال'], en: ['Reception'] }, door: { x: 118, y: 414 }, box: { x: 80, y: 398, width: 76, height: 100 } },
    { id: 'assessment', type: 'assessment', name: { ar: 'غرفة التقييم الأولي', en: 'Initial Assessment Room' }, label: { ar: ['التقييم', 'الأولي'], en: ['Initial', 'assess-', 'ment'] }, door: { x: 196, y: 414 }, box: { x: 158, y: 398, width: 76, height: 100 } },
    { id: 'waiting-main', type: 'waiting', name: { ar: 'صالة الانتظار الرئيسية', en: 'Main Waiting Hall' }, label: { ar: ['صالة الانتظار', 'الرئيسية'], en: ['Main', 'Waiting Hall'] }, door: { x: 157, y: 346 }, box: { x: 40, y: 210, width: 300, height: 140 } },
    { id: 'room-a', type: 'exam', name: { ar: 'غرفة الفحص A', en: 'Examination Room A' }, label: { ar: ['غرفة', 'الفحص A'], en: ['Exam', 'Room A'] }, door: { x: 106, y: 146 }, box: { x: 60, y: 62, width: 92, height: 100 } },
    { id: 'room-b', type: 'exam', name: { ar: 'غرفة الفحص B', en: 'Examination Room B' }, label: { ar: ['غرفة', 'الفحص B'], en: ['Exam', 'Room B'] }, door: { x: 202, y: 146 }, box: { x: 156, y: 62, width: 92, height: 100 } },
    { id: 'room-c', type: 'exam', name: { ar: 'غرفة الفحص C', en: 'Examination Room C' }, label: { ar: ['غرفة', 'الفحص C'], en: ['Exam', 'Room C'] }, door: { x: 298, y: 146 }, box: { x: 252, y: 62, width: 92, height: 100 } },
    { id: 'laboratory', type: 'department', name: { ar: 'المختبر', en: 'Laboratory' }, label: { ar: ['المختبر'], en: ['Lab'] }, door: { x: 274, y: 414 }, box: { x: 236, y: 398, width: 76, height: 100 } },
    { id: 'restrooms', type: 'restroom', name: { ar: 'دورات المياه', en: 'Restrooms' }, label: { ar: ['دورات', 'المياه'], en: ['Rest-', 'rooms'] }, door: { x: 352, y: 414 }, box: { x: 314, y: 398, width: 76, height: 100 } },
    { id: 'exit', type: 'exit', name: { ar: 'المخرج', en: 'Exit' }, label: { ar: ['المخرج'], en: ['Exit'] }, door: { x: 370, y: 60 }, box: { x: 332, y: 8, width: 64, height: 38 } },
  ],
  corridor: {
    'south-west': { x: 60, y: 380, near: 'reception' },
    's-reception': { x: 118, y: 380 },
    's-hall': { x: 157, y: 380 },
    's-assessment': { x: 196, y: 380 },
    's-laboratory': { x: 274, y: 380 },
    's-restrooms': { x: 352, y: 380 },
    'south-east': { x: 370, y: 380, near: 'restrooms' },
    'north-east': { x: 370, y: 180, near: 'room-c' },
    'n-room-c': { x: 298, y: 180 },
    'n-room-b': { x: 202, y: 180 },
    'n-room-a': { x: 106, y: 180 },
  },
  corridorEdges: [
    ['south-west', 's-reception'], ['s-reception', 's-hall'], ['s-hall', 's-assessment'], ['s-assessment', 's-laboratory'], ['s-laboratory', 's-restrooms'], ['s-restrooms', 'south-east'],
    ['south-east', 'north-east'], ['north-east', 'n-room-c'], ['n-room-c', 'n-room-b'], ['n-room-b', 'n-room-a'],
  ],
  doorEdges: [
    ['entrance', 'south-west'], ['exit', 'north-east'], ['waiting-main', 's-hall'], ['reception', 's-reception'], ['assessment', 's-assessment'],
    ['laboratory', 's-laboratory'], ['restrooms', 's-restrooms'], ['room-a', 'n-room-a'], ['room-b', 'n-room-b'], ['room-c', 'n-room-c'],
  ],
};

export const FLOOR_PLANS = { hayat, noor };
export type FloorPlanId = keyof typeof FLOOR_PLANS;
export const FLOOR_PLAN_IDS = Object.keys(FLOOR_PLANS) as [FloorPlanId, ...FloorPlanId[]];

const ofType = (plan: FloorPlan, type: HospitalLocation['type']) =>
  plan.locations.filter((l) => l.type === type).map(({ id, name }): { mapKey: string; name: Name } => ({ mapKey: id, name }));
/** The rooms and waiting areas a hospital starts with, and returns to after a demo reset. */
export const defaultPlaces = (id: FloorPlanId) => ({ rooms: ofType(FLOOR_PLANS[id], 'exam'), waitingAreas: ofType(FLOOR_PLANS[id], 'waiting') });

/** Breaks a name staff wrote into lines that fit the drawn room. */
function fitLabel(text: string, { width, height }: { width: number; height: number }) {
  const perLine = Math.max(6, Math.floor(width / 9.5));
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= perLine) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  const longest = Math.max(...lines.map((line) => line.length));
  return { lines, fontSize: Math.min(16, (width * 0.94) / (longest * 0.6), (height * 0.9) / (lines.length * 1.25)) };
}

type NamedPlace = { mapKey: string | null; name: Name; active: boolean };
/** The drawing with the names and open places the hospital has now. */
export function hospitalPlan(hospital: { floorPlan: FloorPlanId; rooms: readonly NamedPlace[]; waitingAreas: readonly NamedPlace[] }): FloorPlan {
  const plan = FLOOR_PLANS[hospital.floorPlan];
  const places = [...hospital.rooms, ...hospital.waitingAreas];
  return {
    ...plan,
    locations: plan.locations.map((location) => {
      const place = places.find((p) => p.mapKey === location.id);
      if (!place) return location;
      const { name, active } = place;
      if (name.ar === location.name.ar && name.en === location.name.en) return { ...location, closed: !active };
      const [ar, en] = [fitLabel(name.ar, location.box), fitLabel(name.en, location.box)];
      return { ...location, name, closed: !active, label: { ar: ar.lines, en: en.lines }, fontSize: Math.min(ar.fontSize, en.fontSize) };
    }),
  };
}

export const DEFAULT_CONTACT: Name = {
  ar: 'نادِ أقرب موظف، أو توجّه إلى الاستقبال. إذا تغيّرت حالتك، تحدّث مع أقرب موظف فورًا.',
  en: 'Call out to the nearest staff member, or go to reception. If your condition has changed, speak to the nearest staff member immediately.',
};
