import { and, eq, gt, lt } from 'drizzle-orm';
import { STAFF_SESSION_HOURS } from '../../shared/constants.ts';
import { sessions, users } from '../../shared/schema.ts';
import type { StaffUser } from '../../shared/types.ts';
import { db } from '../database/db.ts';
import { hashPassword, randomToken, sha256, verifyPassword } from '../utils/crypto.ts';
import { AppError } from '../utils/errors.ts';
import { audit } from './audit.service.ts';

// Checked when the username is unknown, so response time does not reveal which usernames exist.
const decoyHash = hashPassword(randomToken());

export async function login(username: string, password: string) {
  const [user] = await db.select().from(users).where(eq(users.username, username));
  const valid = await verifyPassword(password, user?.passwordHash ?? (await decoyHash));
  if (!user || !valid) throw new AppError(401, 'INVALID_CREDENTIALS', 'Wrong username or password');

  const token = randomToken();
  const expiry = new Date(Date.now() + STAFF_SESSION_HOURS * 3_600_000);
  await db.delete(sessions).where(lt(sessions.expiry, new Date()));
  await db.insert(sessions).values({ id: sha256(token), userId: user.id, expiry });
  await audit(db, { userId: user.id, action: 'user.login', entityType: 'user', entityId: user.id });
  return { token, expiry, user: { id: user.id, username: user.username, role: user.role } satisfies StaffUser };
}

export async function logout(token: string | undefined) {
  if (token) await db.delete(sessions).where(eq(sessions.id, sha256(token)));
}

export async function findStaffSession(token: string | undefined): Promise<StaffUser | null> {
  if (!token) return null;
  const [user] = await db
    .select({ id: users.id, username: users.username, role: users.role })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sha256(token)), gt(sessions.expiry, new Date())));
  return user ?? null;
}
