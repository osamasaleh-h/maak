import { asc, eq, sql } from 'drizzle-orm';
import type { z } from 'zod';
import type { HospitalStatus } from '../../shared/constants.ts';
import { DEFAULT_CONTACT } from '../../shared/floor-plans.ts';
import { hospitals, users } from '../../shared/schema.ts';
import type { HospitalSummary } from '../../shared/types.ts';
import type { registerHospitalSchema } from '../../shared/validation.ts';
import { db } from '../database/db.ts';
import { hashPassword } from '../utils/crypto.ts';
import { AppError, notFound } from '../utils/errors.ts';
import { audit } from './audit.service.ts';
import { insertHospital } from './hospitals.service.ts';

const count = (from: string) => sql<number>`(select count(*)::int from ${sql.raw(from)})`;

/** Counts are the only thing taken from visits here. No visit number, stage, report or patient access. */
export async function listHospitals(): Promise<HospitalSummary[]> {
  const rows = await db
    .select({
      hospital: hospitals,
      visits: count('visits v where v.hospital_id = hospitals.id'),
      openVisits: count("visits v where v.hospital_id = hospitals.id and v.current_status <> 'completed'"),
      staff: count('users u where u.hospital_id = hospitals.id'),
      rooms: count('rooms r where r.hospital_id = hospitals.id and r.active'),
    })
    .from(hospitals)
    .orderBy(asc(hospitals.id));
  return rows.map(({ hospital, ...totals }) => ({
    id: hospital.id, code: hospital.code, name: { ar: hospital.nameAr, en: hospital.nameEn }, status: hospital.status, createdAt: hospital.createdAt.toISOString(), totals,
  }));
}

/** The constraint that refused an insert, when that was the reason it failed. */
function violatedConstraint(error: unknown): string | null {
  const cause = (error instanceof Error && error.cause ? error.cause : error) as { code?: string; constraint?: string };
  return cause.code === '23505' ? (cause.constraint ?? null) : null;
}

/** Creates the hospital, its default rooms and both accounts together, or nothing at all. */
export async function registerHospital(input: z.infer<typeof registerHospitalSchema>, userId: number): Promise<HospitalSummary[]> {
  const accounts = await Promise.all((['admin', 'nurse'] as const).map(async (role) => ({ username: input[role].username, passwordHash: await hashPassword(input[role].password), role })));
  try {
    await db.transaction(async (tx) => {
      const hospitalId = await insertHospital(tx, {
        code: input.code, nameAr: input.nameAr, nameEn: input.nameEn, floorPlan: input.floorPlan, contactAr: DEFAULT_CONTACT.ar, contactEn: DEFAULT_CONTACT.en,
      });
      await tx.insert(users).values(accounts.map((account) => ({ ...account, hospitalId })));
      await audit(tx, { userId, action: 'hospital.registered', entityType: 'hospital', entityId: hospitalId, details: { code: input.code } });
    });
  } catch (error) {
    const constraint = violatedConstraint(error);
    if (constraint === 'hospitals_code_unique') throw new AppError(409, 'CODE_TAKEN', 'Another hospital already uses this code');
    if (constraint === 'users_username_unique') throw new AppError(409, 'USERNAME_TAKEN', 'One of the usernames is already in use');
    throw error;
  }
  return listHospitals();
}

/** Visits already open continue whatever the status is. An inactive hospital only stops registering new ones. */
export async function setHospitalStatus(id: number, status: HospitalStatus, userId: number): Promise<HospitalSummary[]> {
  await db.transaction(async (tx) => {
    const [hospital] = await tx.update(hospitals).set({ status }).where(eq(hospitals.id, id)).returning({ id: hospitals.id });
    if (!hospital) throw notFound('Hospital');
    await audit(tx, { userId, action: 'hospital.status', entityType: 'hospital', entityId: id, details: { status } });
  });
  return listHospitals();
}
