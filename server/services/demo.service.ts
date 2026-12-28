import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { FEEDBACK_CATEGORIES, VISIT_STATUSES, type UserRole, type VisitStatus } from '../../shared/constants.ts';
import { alerts, auditLogs, callEvents, feedback, notifications, sessions, statusUpdates, users, visits } from '../../shared/schema.ts';
import { config } from '../config.ts';
import { db } from '../database/db.ts';
import { hashPassword } from '../utils/crypto.ts';
import { AppError } from '../utils/errors.ts';
import { newAccessToken } from './access.service.ts';
import { audit } from './audit.service.ts';
import { messages } from './notifications.service.ts';

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

/** Fictional visits. `steps` maps each stage reached to how many minutes ago it happened. */
type DemoVisit = {
  priority: number | null;
  area: 'A' | 'B' | null;
  room?: number;
  steps: Partial<Record<VisitStatus, number>>;
  report?: { submitted: number; acknowledged?: number; reviewStarted?: number; reviewed?: number };
  feedback?: { rating: number; category: (typeof FEEDBACK_CATEGORIES)[number] | null };
  /** Past visits have their own number and no call entries, so they never reach the public display. */
  pastNumber?: string;
};
const demoVisits: DemoVisit[] = [
  { priority: 4, area: 'A', room: 1, steps: { registered: 190, assessed: 182, waiting: 180, called: 128, in_examination: 124, completed: 80 }, report: { submitted: 150, acknowledged: 147, reviewStarted: 146, reviewed: 140 }, feedback: { rating: 5, category: 'communication' } },
  { priority: 2, area: 'A', room: 1, steps: { registered: 95, assessed: 90, waiting: 88, called: 60, in_examination: 57 } },
  { priority: 3, area: 'B', room: 2, steps: { registered: 72, assessed: 66, waiting: 65, called: 3 } },
  { priority: 3, area: 'A', steps: { registered: 58, assessed: 51, waiting: 50 }, report: { submitted: 14, acknowledged: 11 } },
  { priority: 4, area: 'B', steps: { registered: 41, assessed: 34, waiting: 33 }, report: { submitted: 4 } },
  { priority: null, area: null, steps: { registered: 6 } },
];

const PAST_VISITS = 60;
/**
 * Fictional completed visits from two to seven days ago, numbered ER-041 to ER-100, so that analytics have
 * something to show. The same pattern every time; nothing here is copied from a real hospital.
 */
function pastVisits(): DemoVisit[] {
  let state = 20_26;
  const random = (min: number, max: number) => {
    state = (state * 48_271) % 2_147_483_647;
    return min + (state % (max - min + 1));
  };
  const hours = [0, 2, 7, 8, 9, 9, 10, 10, 11, 12, 13, 14, 15, 16, 17, 17, 18, 18, 19, 19, 20, 20, 21, 21, 22, 23];
  const dates = Array.from({ length: PAST_VISITS }, () => {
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
      pastNumber: `ER-${String(101 - PAST_VISITS + i).padStart(3, '0')}`,
      priority: random(2, 5),
      area: random(0, 1) ? 'A' : 'B',
      room: random(1, 3),
      steps: { registered, assessed, waiting, called, in_examination: inExamination, completed },
      ...(random(1, 3) === 1 && { report: { submitted, acknowledged, reviewStarted: acknowledged - 1, reviewed: acknowledged - random(2, 5) } }),
      ...(random(1, 5) <= 3 && { feedback: { rating: [2, 3, 3, 4, 4, 4, 5, 5][random(0, 7)]!, category: [...FEEDBACK_CATEGORIES, null][random(0, 5)]! } }),
    };
  });
}

export async function seedStaff() {
  const accounts: [string, string | undefined, UserRole][] = [
    [config.DEMO_NURSE_USERNAME, config.DEMO_NURSE_PASSWORD, 'nurse'],
    [config.DEMO_ADMIN_USERNAME, config.DEMO_ADMIN_PASSWORD, 'admin'],
  ];
  for (const [username, password, role] of accounts) {
    if (!password || password === 'change-me') throw new Error(`Set a real password for the demo ${role} account in .env`);
    const passwordHash = await hashPassword(password);
    await db.insert(users).values({ username, passwordHash, role }).onConflictDoUpdate({ target: users.username, set: { passwordHash, role } });
  }
  // Passwords may have changed, so everyone signs in again.
  await db.delete(sessions);
}

/** Erases all visits and restores the fictional starting data. Staff accounts are kept. */
export async function resetDemoData(userId: number | null) {
  if (!config.DEMO_MODE) throw new AppError(403, 'DEMO_DISABLED', 'Demo reset needs DEMO_MODE=true');
  await db.transaction(async (tx) => {
    const [nurse] = await tx.select({ id: users.id }).from(users).where(sql`${users.role} = 'nurse'`).limit(1);
    const staffId = nurse?.id ?? null;
    await tx.execute(sql`truncate table ${visits} restart identity cascade`);
    await tx.execute(sql`alter sequence visit_number_seq restart with 101`);

    for (const demo of [...pastVisits(), ...demoVisits]) {
      const { token: _unused, ...access } = newAccessToken();
      const reached = VISIT_STATUSES.filter((status) => demo.steps[status] !== undefined);
      const at = (status: VisitStatus) => (demo.steps[status] === undefined ? null : minutesAgo(demo.steps[status]));
      const latest = reached.at(-1)!;
      const [visit] = await tx
        .insert(visits)
        .values({
          ...access,
          publicVisitNumber: demo.pastNumber ?? sql`'ER-' || nextval('visit_number_seq')`,
          currentStatus: latest,
          staffAssignedPriority: demo.priority,
          waitingArea: demo.area,
          assignedRoom: demo.room ?? null,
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
      if (calledAt && demo.room && !demo.pastNumber) {
        await tx.insert(callEvents).values({ visitId, publicVisitNumber: visit!.publicVisitNumber, roomNumber: demo.room, calledBy: staffId, createdAt: calledAt });
        await tx.insert(notifications).values({ visitId, notificationType: 'called', ...messages.called(demo.room), createdAt: calledAt });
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
    await audit(tx, { userId, action: 'demo.reset', entityType: 'system' });
  });
}
