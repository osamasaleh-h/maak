import { and, eq, ne, or, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { hospitals, rooms, visits, waitingAreas } from '../../shared/schema.ts';
import type { HospitalInfo } from '../../shared/types.ts';
import type { createPlaceSchema, updateContactSchema, updatePlaceSchema } from '../../shared/validation.ts';
import { db, type Tx } from '../database/db.ts';
import { AppError, notFound } from '../utils/errors.ts';
import { audit } from './audit.service.ts';
import { getHospital, type PlaceTable, type Staff } from './hospitals.service.ts';

export const placeTables = { rooms, 'waiting-areas': waitingAreas };
const entityOf = (table: PlaceTable) => (table === rooms ? 'room' : 'waiting_area') as 'room' | 'waiting_area';

/** One settings change at a time per hospital, so two administrators cannot create the same name together. */
const lockHospital = (tx: Tx, id: number) => tx.select({ id: hospitals.id }).from(hospitals).where(eq(hospitals.id, id)).for('no key update');

/** Two open places with one name would send patients to the wrong door. */
async function requireFreeName(tx: Tx, table: PlaceTable, hospitalId: number, id: number, name: { nameAr: string; nameEn: string }) {
  const [same] = await tx.select({ id: table.id }).from(table).where(and(
    eq(table.hospitalId, hospitalId), ne(table.id, id), eq(table.active, true),
    or(sql`lower(${table.nameAr}) = lower(${name.nameAr})`, sql`lower(${table.nameEn}) = lower(${name.nameEn})`),
  ));
  if (same) throw new AppError(409, 'NAME_TAKEN', 'Another place in this hospital already has this name');
}

/** A new place has no position on the floor plan. Patients can be called there, and the map tells them to ask staff. */
export async function addPlace(staff: Staff, table: PlaceTable, input: z.infer<typeof createPlaceSchema>): Promise<HospitalInfo> {
  await db.transaction(async (tx) => {
    await lockHospital(tx, staff.hospitalId);
    await requireFreeName(tx, table, staff.hospitalId, 0, input);
    const [place] = await tx.insert(table).values({ ...input, hospitalId: staff.hospitalId }).returning({ id: table.id });
    await audit(tx, { userId: staff.id, action: 'settings.place_added', entityType: entityOf(table), entityId: place!.id, details: input });
  });
  return getHospital(staff.hospitalId);
}

export async function updatePlace(staff: Staff, table: PlaceTable, id: number, input: z.infer<typeof updatePlaceSchema>): Promise<HospitalInfo> {
  await db.transaction(async (tx) => {
    await lockHospital(tx, staff.hospitalId);
    // Waits for anyone assigning this place right now, so the check below sees their visit.
    const [place] = await tx.select().from(table).where(and(eq(table.id, id), eq(table.hospitalId, staff.hospitalId))).for('update');
    if (!place) throw notFound('Place');
    const next = { nameAr: input.nameAr ?? place.nameAr, nameEn: input.nameEn ?? place.nameEn, active: input.active ?? place.active };
    if (next.active) await requireFreeName(tx, table, staff.hospitalId, id, next);
    if (place.active && !next.active) {
      const column = table === rooms ? visits.roomId : visits.waitingAreaId;
      const [used] = await tx.select({ id: visits.id }).from(visits).where(and(eq(visits.hospitalId, staff.hospitalId), eq(column, id), ne(visits.currentStatus, 'completed'))).limit(1);
      if (used) throw new AppError(409, 'PLACE_IN_USE', 'A visit that is still open uses this place');
    }
    await tx.update(table).set(next).where(eq(table.id, id));
    await audit(tx, {
      userId: staff.id, action: 'settings.place_changed', entityType: entityOf(table), entityId: id,
      details: { fromAr: place.nameAr, fromEn: place.nameEn, toAr: next.nameAr, toEn: next.nameEn, active: next.active ? 1 : 0 },
    });
  });
  return getHospital(staff.hospitalId);
}

export async function updateContact(staff: Staff, input: z.infer<typeof updateContactSchema>): Promise<HospitalInfo> {
  await db.transaction(async (tx) => {
    await tx.update(hospitals).set(input).where(eq(hospitals.id, staff.hospitalId));
    await audit(tx, { userId: staff.id, action: 'settings.contact_changed', entityType: 'hospital', entityId: staff.hospitalId });
  });
  return getHospital(staff.hospitalId);
}
