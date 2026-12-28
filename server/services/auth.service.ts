import { and, eq, gt, lt } from 'drizzle-orm';
import { STAFF_SESSION_HOURS } from '../../shared/constants.ts';
import { hospitals, sessions, users } from '../../shared/schema.ts';
import type { StaffUser } from '../../shared/types.ts';
import { db } from '../database/db.ts';
import { hashPassword, randomToken, sha256, verifyPassword } from '../utils/crypto.ts';
import { AppError } from '../utils/errors.ts';
import { audit } from './audit.service.ts';

// Checked when the username is unknown, so response time does not reveal which usernames exist.
const decoyHash = hashPassword(randomToken());

type UserRow = Pick<typeof users.$inferSelect, 'id' | 'username' | 'role'>;
type HospitalRow = Pick<typeof hospitals.$inferSelect, 'code' | 'nameAr' | 'nameEn'>;
const describe = ({ id, username, role }: UserRow, hospital: HospitalRow | null): StaffUser => ({
  id, username, role, hospital: hospital && { code: hospital.code, name: { ar: hospital.nameAr, en: hospital.nameEn } },
});

export async function login(username: string, password: string) {
  const [found] = await db.select({ user: users, hospital: hospitals }).from(users).leftJoin(hospitals, eq(hospitals.id, users.hospitalId)).where(eq(users.username, username));
  const user = found?.user;
  const valid = await verifyPassword(password, user?.passwordHash ?? (await decoyHash));
  if (!user || !valid) throw new AppError(401, 'INVALID_CREDENTIALS', 'Wrong username or password');

  const token = randomToken();
  const expiry = new Date(Date.now() + STAFF_SESSION_HOURS * 3_600_000);
  await db.delete(sessions).where(lt(sessions.expiry, new Date()));
  await db.insert(sessions).values({ id: sha256(token), userId: user.id, expiry });
  await audit(db, { userId: user.id, action: 'user.login', entityType: 'user', entityId: user.id });
  return { token, expiry, user: describe(user, found.hospital) };
}

export async function logout(token: string | undefined) {
  if (token) await db.delete(sessions).where(eq(sessions.id, sha256(token)));
}

export async function findStaffSession(token: string | undefined): Promise<{ user: StaffUser; hospitalId: number | null } | null> {
  if (!token) return null;
  const [row] = await db
    .select({ user: users, hospital: hospitals })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(hospitals, eq(hospitals.id, users.hospitalId))
    .where(and(eq(sessions.id, sha256(token)), gt(sessions.expiry, new Date())));
  return row ? { user: describe(row.user, row.hospital), hospitalId: row.user.hospitalId } : null;
}
