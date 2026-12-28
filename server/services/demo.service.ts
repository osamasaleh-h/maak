import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { VISIT_STATUSES, type UserRole, type VisitStatus } from '../../shared/constants.ts';
import { alerts, auditLogs, callEvents, notifications, sessions, statusUpdates, users, visits } from '../../shared/schema.ts';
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
};
const demoVisits: DemoVisit[] = [
  { priority: 4, area: 'A', room: 1, steps: { registered: 190, assessed: 182, waiting: 180, called: 128, in_examination: 124, completed: 80 }, report: { submitted: 150, acknowledged: 147, reviewStarted: 146, reviewed: 140 } },
  { priority: 2, area: 'A', room: 1, steps: { registered: 95, assessed: 90, waiting: 88, called: 60, in_examination: 57 } },
  { priority: 3, area: 'B', room: 2, steps: { registered: 72, assessed: 66, waiting: 65, called: 3 } },
  { priority: 3, area: 'A', steps: { registered: 58, assessed: 51, waiting: 50 }, report: { submitted: 14, acknowledged: 11 } },
  { priority: 4, area: 'B', steps: { registered: 41, assessed: 34, waiting: 33 }, report: { submitted: 4 } },
  { priority: null, area: null, steps: { registered: 6 } },
];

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

    for (const demo of demoVisits) {
      const { token: _unused, ...access } = newAccessToken();
      const reached = VISIT_STATUSES.filter((status) => demo.steps[status] !== undefined);
      const at = (status: VisitStatus) => (demo.steps[status] === undefined ? null : minutesAgo(demo.steps[status]));
      const latest = reached.at(-1)!;
      const [visit] = await tx
        .insert(visits)
        .values({
          ...access,
          publicVisitNumber: sql`'ER-' || nextval('visit_number_seq')`,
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
      if (calledAt && demo.room) {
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
