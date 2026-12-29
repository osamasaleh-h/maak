import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { FEEDBACK_CATEGORIES, DEFAULT_HOSPITAL_CODE, VISIT_STATUSES, type UserRole, type VisitStatus } from '../../shared/constants.ts';
import { DEFAULT_CONTACT, defaultPlaces, type FloorPlanId } from '../../shared/floor-plans.ts';
import { messages } from '../../shared/messages.ts';
import { alerts, auditLogs, callEvents, feedback, hospitals, notifications, rooms, sessions, statusUpdates, users, visits, waitingAreas } from '../../shared/schema.ts';
import { config } from '../config.ts';
import { db, type Tx } from '../database/db.ts';
import { hashPassword } from '../utils/crypto.ts';
import { AppError } from '../utils/errors.ts';
import { newAccessToken } from './access.service.ts';
import { audit } from './audit.service.ts';
import { insertHospital, takeVisitNumber, type PlaceTable } from './hospitals.service.ts';

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

/** Fictional visits. `area` and `room` count from the hospital's first place. `steps` maps each stage reached to how many minutes ago it happened. */
type DemoVisit = {
  priority: number | null;
  reason: string;
  area: number | null;
  room?: number;
  steps: Partial<Record<VisitStatus, number>>;
  report?: { submitted: number; acknowledged?: number; reviewStarted?: number; reviewed?: number };
  feedback?: { rating: number; category: (typeof FEEDBACK_CATEGORIES)[number] | null };
  /** Past visits have their own number and no call entries, so they never reach the public display. */
  pastNumber?: string;
};
const demoVisits: DemoVisit[] = [
  { priority: 4, reason: 'حرارة وسعال منذ يومين', area: 1, room: 1, steps: { registered: 190, assessed: 182, waiting: 180, called: 128, in_examination: 124, completed: 80 }, report: { submitted: 150, acknowledged: 147, reviewStarted: 146, reviewed: 140 }, feedback: { rating: 5, category: 'communication' } },
  { priority: 2, reason: 'ألم في البطن', area: 1, room: 1, steps: { registered: 95, assessed: 90, waiting: 88, called: 60, in_examination: 57 } },
  { priority: 3, reason: 'ألم في الكاحل بعد سقوط', area: 2, room: 2, steps: { registered: 72, assessed: 66, waiting: 65, called: 3 } },
  { priority: 3, reason: 'دوخة منذ الصباح', area: 1, steps: { registered: 58, assessed: 51, waiting: 50 }, report: { submitted: 14, acknowledged: 11 } },
  { priority: 4, reason: 'جرح صغير في اليد', area: 2, steps: { registered: 41, assessed: 34, waiting: 33 }, report: { submitted: 4 } },
  { priority: null, reason: 'صداع', area: null, steps: { registered: 6 } },
];
/** A quieter department for the other hospitals. */
const otherDemoVisits: DemoVisit[] = [
  { priority: 3, reason: 'ألم في الظهر', area: 1, room: 1, steps: { registered: 130, assessed: 124, waiting: 122, called: 85, in_examination: 82, completed: 40 }, feedback: { rating: 4, category: 'communication' } },
  { priority: 2, reason: 'حرارة', area: 1, room: 2, steps: { registered: 64, assessed: 58, waiting: 57, called: 5 } },
  { priority: 4, reason: 'ألم في الركبة بعد التمرين', area: 1, steps: { registered: 35, assessed: 29, waiting: 28 } },
];

/** Fictional, in the patient's words. Chosen by position, never related to the priority. */
const PAST_REASONS = ['ألم في البطن', 'حرارة', 'ألم في الظهر', 'إصابة أثناء الرياضة', 'صداع', 'سعال', 'جرح في الإصبع', 'دوخة', 'ألم في الأذن'];

type History = { seed: number; count: number };
/**
 * Fictional completed visits from two to seven days ago, numbered up to ER-100, so that analytics have
 * something to show. The same pattern every time; nothing here is copied from a real hospital.
 */
function pastVisits({ seed, count }: History): DemoVisit[] {
  let state = seed;
  const random = (min: number, max: number) => {
    state = (state * 48_271) % 2_147_483_647;
    return min + (state % (max - min + 1));
  };
  const hours = [0, 2, 7, 8, 9, 9, 10, 10, 11, 12, 13, 14, 15, 16, 17, 17, 18, 18, 19, 19, 20, 20, 21, 21, 22, 23];
  const dates = Array.from({ length: count }, () => {
    const date = new Date();
    date.setDate(date.getDate() - random(2, 7));
    date.setHours(hours[random(0, hours.length - 1)]!, random(0, 59), 0, 0);
    return date.getTime();
  }).sort((a, b) => a - b);
  return dates.map((registeredAt, i) => {
    const registered = (Date.now() - registeredAt) / 60_000;
    const assessed = registered - random(4, 12);
    const waiting = assessed - random(1, 3);
    const called = waiting - random(15, 85);
    const inExamination = called - random(2, 6);
    const completed = inExamination - random(20, 70);
    const submitted = waiting - random(5, 14);
    const acknowledged = submitted - random(1, 5);
    return {
      pastNumber: `ER-${String(101 - count + i).padStart(3, '0')}`,
      reason: PAST_REASONS[i % PAST_REASONS.length]!,
      priority: random(2, 5),
      area: random(0, 1) ? 1 : 2,
      room: random(1, 3),
      steps: { registered, assessed, waiting, called, in_examination: inExamination, completed },
      ...(random(1, 3) === 1 && { report: { submitted, acknowledged, reviewStarted: acknowledged - 1, reviewed: acknowledged - random(2, 5) } }),
      ...(random(1, 5) <= 3 && { feedback: { rating: [2, 3, 3, 4, 4, 4, 5, 5][random(0, 7)]!, category: [...FEEDBACK_CATEGORIES, null][random(0, 5)]! } }),
    };
  });
}

type Account = { username: string; password: string | undefined; role: UserRole };
const staffOf = (code: string): Account[] => (code === DEFAULT_HOSPITAL_CODE
  ? [
      { username: config.DEMO_NURSE_USERNAME, password: config.DEMO_NURSE_PASSWORD, role: 'nurse' },
      { username: config.DEMO_ADMIN_USERNAME, password: config.DEMO_ADMIN_PASSWORD, role: 'admin' },
    ]
  : [
      { username: config.DEMO_NOOR_NURSE_USERNAME, password: config.DEMO_NOOR_NURSE_PASSWORD, role: 'nurse' },
      { username: config.DEMO_NOOR_ADMIN_USERNAME, password: config.DEMO_NOOR_ADMIN_PASSWORD, role: 'admin' },
    ]);
const superAdmin = (): Account => ({ username: config.DEMO_SUPER_ADMIN_USERNAME, password: config.DEMO_SUPER_ADMIN_PASSWORD, role: 'super_admin' });

async function prepare({ username, password, role }: Account, hospitalId: number | null) {
  if (!password || password === 'change-me') throw new Error(`Set a real password for the demo account "${username}" in .env`);
  return { username, role, hospitalId, passwordHash: await hashPassword(password) };
}

const NOOR_CODE = 'noor';
const hospitalId = async (code: string) => (await db.select({ id: hospitals.id }).from(hospitals).where(eq(hospitals.code, code)))[0]?.id;

/**
 * Adds the second hospital and the super administrator when they are missing. Changes nothing that exists,
 * so it is safe on a database already in use. Returns what it added.
 */
export async function addDemoHospitals(): Promise<string[]> {
  const added: string[] = [];
  const admin = await prepare(superAdmin(), null);
  if ((await db.insert(users).values(admin).onConflictDoNothing().returning({ id: users.id })).length) added.push('super administrator');
  if (!(await hospitalId(NOOR_CODE))) {
    const staff = await Promise.all(staffOf(NOOR_CODE).map((account) => prepare(account, 0)));
    const id = await db.transaction(async (tx) => {
      const created = await insertHospital(tx, {
        code: NOOR_CODE, nameAr: 'مستشفى النور التجريبي', nameEn: 'Al Noor Demo Hospital', status: 'trial', floorPlan: 'noor',
        contactAr: DEFAULT_CONTACT.ar, contactEn: DEFAULT_CONTACT.en,
      });
      await tx.insert(users).values(staff.map((user) => ({ ...user, hospitalId: created })));
      return created;
    });
    await resetDemoData(id, null);
    added.push('Al Noor Demo Hospital');
  }
  return added;
}

/** For a new installation: demo passwords from .env, and starting data in both hospitals. Erases their visits. */
export async function seedEverything() {
  await addDemoHospitals();
  const accounts = [await prepare(superAdmin(), null)];
  for (const code of [DEFAULT_HOSPITAL_CODE, NOOR_CODE]) {
    const id = (await hospitalId(code))!;
    accounts.push(...(await Promise.all(staffOf(code).map((account) => prepare(account, id)))));
    await resetDemoData(id, null);
  }
  for (const user of accounts) await db.insert(users).values(user).onConflictDoUpdate({ target: users.username, set: user });
  // Passwords may have changed, so everyone signs in again.
  await db.delete(sessions);
}

/** Original names, all open. Places added later are closed, not deleted. */
async function restorePlaces(tx: Tx, table: PlaceTable, hospitalId: number, places: ReturnType<typeof defaultPlaces>['rooms']) {
  await tx.update(table).set({ active: false }).where(and(eq(table.hospitalId, hospitalId), isNull(table.mapKey)));
  const rows = [];
  for (const { mapKey, name } of places) {
    const values = { nameAr: name.ar, nameEn: name.en, active: true };
    const [row] = await tx.insert(table).values({ hospitalId, mapKey, ...values }).onConflictDoUpdate({ target: [table.hospitalId, table.mapKey], set: values }).returning();
    rows.push(row!);
  }
  return rows;
}

/** Erases the visits of one hospital and restores its fictional starting data. Its staff accounts and every other hospital are untouched. */
export async function resetDemoData(hospitalId: number, userId: number | null) {
  if (!config.DEMO_MODE) throw new AppError(403, 'DEMO_DISABLED', 'Demo reset needs DEMO_MODE=true');
  await db.transaction(async (tx) => {
    // Taken first, so nobody registers a visit until this is finished.
    const [hospital] = await tx.update(hospitals).set({ nextVisitNumber: 101 }).where(eq(hospitals.id, hospitalId)).returning();
    const isDefault = hospital!.code === DEFAULT_HOSPITAL_CODE;
    const [nurse] = await tx.select({ id: users.id }).from(users).where(and(eq(users.role, 'nurse'), eq(users.hospitalId, hospitalId))).orderBy(users.id).limit(1);
    const staffId = nurse?.id ?? null;
    await tx.delete(visits).where(eq(visits.hospitalId, hospitalId));
    const defaults = defaultPlaces(hospital!.floorPlan as FloorPlanId);
    const ownRooms = await restorePlaces(tx, rooms, hospitalId, defaults.rooms);
    const ownAreas = await restorePlaces(tx, waitingAreas, hospitalId, defaults.waitingAreas);
    const pick = <T>(list: T[], number: number | null | undefined) => (number ? list[(number - 1) % list.length]! : null);
    const history = isDefault ? { seed: 20_26, count: 60 } : { seed: 7_000 + hospitalId, count: 35 };

    for (const demo of [...pastVisits(history), ...(isDefault ? demoVisits : otherDemoVisits)]) {
      const { token: _unused, ...access } = newAccessToken();
      const reached = VISIT_STATUSES.filter((status) => demo.steps[status] !== undefined);
      const at = (status: VisitStatus) => (demo.steps[status] === undefined ? null : minutesAgo(demo.steps[status]));
      const latest = reached.at(-1)!;
      const room = pick(ownRooms, demo.room);
      const [visit] = await tx
        .insert(visits)
        .values({
          ...access,
          hospitalId,
          publicVisitNumber: demo.pastNumber ?? (await takeVisitNumber(tx, hospitalId)).publicVisitNumber,
          currentStatus: latest,
          staffAssignedPriority: demo.priority,
          visitReason: demo.reason,
          waitingAreaId: pick(ownAreas, demo.area)?.id ?? null,
          roomId: room?.id ?? null,
          registeredAt: at('registered')!,
          waitingStartedAt: at('waiting'),
          calledAt: at('called'),
          completedAt: at('completed'),
          updatedAt: at(latest)!,
        })
        .returning();
      const visitId = visit!.id;

      await tx.insert(statusUpdates).values(
        reached.map((status, i) => ({ visitId, previousStatus: reached[i - 1] ?? null, newStatus: status, updatedBy: staffId, createdAt: at(status)! })),
      );
      await tx.insert(auditLogs).values(
        reached.map((status, i): typeof auditLogs.$inferInsert => ({
          visitId, userId: staffId, entityType: 'visit', entityId: visitId, createdAt: at(status)!,
          ...(i === 0
            ? { action: 'visit.created', details: { status } }
            : { action: 'visit.status', details: { from: reached[i - 1]!, to: status } }),
        })),
      );
      const calledAt = at('called');
      if (demo.feedback) await tx.insert(feedback).values({ visitId, ...demo.feedback, createdAt: at('completed')! });
      if (calledAt && room && !demo.pastNumber) {
        await tx.insert(callEvents).values({ visitId, publicVisitNumber: visit!.publicVisitNumber, roomId: room.id, roomNameAr: room.nameAr, roomNameEn: room.nameEn, calledBy: staffId, createdAt: calledAt });
        await tx.insert(notifications).values({ visitId, notificationType: 'called', ...messages.called({ ar: room.nameAr, en: room.nameEn }), createdAt: calledAt });
      }
      if (demo.report) {
        const { submitted, acknowledged, reviewStarted, reviewed } = demo.report;
        const when = (minutes?: number) => (minutes === undefined ? null : minutesAgo(minutes));
        await tx.insert(alerts).values({
          visitId,
          clientRequestId: randomUUID(),
          status: reviewed ? 'reviewed' : reviewStarted ? 'under_review' : acknowledged ? 'acknowledged' : 'submitted',
          submittedAt: when(submitted)!,
          acknowledgedAt: when(acknowledged),
          acknowledgedBy: acknowledged ? staffId : null,
          reviewStartedAt: when(reviewStarted),
          reviewedAt: when(reviewed),
          reviewedBy: reviewed ? staffId : null,
        });
      }
    }
    await audit(tx, { userId, action: 'demo.reset', entityType: 'hospital', entityId: hospitalId });
  });
}
