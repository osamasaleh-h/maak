import { and, asc, eq, sql } from 'drizzle-orm';
import { defaultPlaces, type FloorPlanId } from '../../shared/floor-plans.ts';
import { hospitals, rooms, visits, waitingAreas } from '../../shared/schema.ts';
import type { HospitalInfo, HospitalPlace, Place } from '../../shared/types.ts';
import { db, type Tx } from '../database/db.ts';
import { AppError, notFound } from '../utils/errors.ts';

/** Who is acting, and for which hospital. Built only from the signed-in session, never from client input. */
export type Staff = { id: number; hospitalId: number };
export type PlaceTable = typeof rooms | typeof waitingAreas;
type PlaceRow = typeof rooms.$inferSelect;

export const toPlace = (row: Pick<PlaceRow, 'id' | 'mapKey' | 'nameAr' | 'nameEn'> | null): Place | null =>
  row && { id: row.id, mapKey: row.mapKey, name: { ar: row.nameAr, en: row.nameEn } };
const toHospitalPlace = (row: PlaceRow): HospitalPlace => ({ ...toPlace(row)!, active: row.active });

async function describe(where: ReturnType<typeof eq>): Promise<HospitalInfo> {
  const [hospital] = await db.select().from(hospitals).where(where);
  if (!hospital) throw notFound('Hospital');
  const places = (table: PlaceTable) => db.select().from(table).where(eq(table.hospitalId, hospital.id)).orderBy(asc(table.id));
  const [roomRows, areaRows] = await Promise.all([places(rooms), places(waitingAreas)]);
  return {
    code: hospital.code,
    name: { ar: hospital.nameAr, en: hospital.nameEn },
    floorPlan: hospital.floorPlan as FloorPlanId,
    rooms: roomRows.map(toHospitalPlace),
    waitingAreas: areaRows.map(toHospitalPlace),
    contact: { ar: hospital.contactAr, en: hospital.contactEn },
  };
}
export const getHospital = (hospitalId: number) => describe(eq(hospitals.id, hospitalId));
/** The visit decides the hospital, so a QR code always opens the right one. */
export const getHospitalOfVisit = (visitId: number) =>
  describe(eq(hospitals.id, sql`(select v.hospital_id from visits v where v.id = ${visitId})`));

/**
 * Finds a place staff want to use, and keeps it open until the change is saved. A place of another hospital
 * looks exactly like one that does not exist.
 */
export async function requireOpenPlace(tx: Tx, table: PlaceTable, hospitalId: number, id: number): Promise<PlaceRow> {
  const [place] = await tx.select().from(table).where(and(eq(table.id, id), eq(table.hospitalId, hospitalId))).for('share');
  if (!place) throw notFound('Place');
  if (!place.active) throw new AppError(409, 'PLACE_INACTIVE', 'This place is not in use any more');
  return place;
}

/** Takes the hospital's next number. The row stays locked until the visit is saved, so no two visits share one. */
export async function takeVisitNumber(tx: Tx, hospitalId: number) {
  const [row] = await tx
    .update(hospitals)
    .set({ nextVisitNumber: sql`${hospitals.nextVisitNumber} + 1` })
    .where(eq(hospitals.id, hospitalId))
    .returning({ next: hospitals.nextVisitNumber, status: hospitals.status });
  return { publicVisitNumber: `ER-${row!.next - 1}`, status: row!.status };
}

export type NewHospital = Omit<typeof hospitals.$inferInsert, 'floorPlan'> & { floorPlan: FloorPlanId };
/** Creates a hospital with the default rooms and waiting areas of its floor plan. */
export async function insertHospital(tx: Tx, values: NewHospital): Promise<number> {
  const [hospital] = await tx.insert(hospitals).values(values).returning({ id: hospitals.id });
  const hospitalId = hospital!.id;
  const places = defaultPlaces(values.floorPlan);
  const rows = (list: typeof places.rooms) => list.map(({ mapKey, name }) => ({ hospitalId, mapKey, nameAr: name.ar, nameEn: name.en }));
  await tx.insert(rooms).values(rows(places.rooms));
  await tx.insert(waitingAreas).values(rows(places.waitingAreas));
  return hospitalId;
}

export const visitsOf = (hospitalId: number) => db.select({ id: visits.id }).from(visits).where(eq(visits.hospitalId, hospitalId));
