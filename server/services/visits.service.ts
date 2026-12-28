import { and, desc, eq, gt, ilike, isNull, ne, sql, type SQL } from 'drizzle-orm';
import type { z } from 'zod';
import { VISIT_STATUSES, type VisitStatus } from '../../shared/constants.ts';
import { alerts, callEvents, feedback, notifications, statusUpdates, visitNumberSequence, visits } from '../../shared/schema.ts';
import type { JourneyStage, NurseSummary, PatientVisit, StaffVisit, VisitAccess, VisitList } from '../../shared/types.ts';
import type { createVisitSchema, listVisitsSchema, updateLocationSchema } from '../../shared/validation.ts';
import { db, type Tx } from '../database/db.ts';
import { AppError, notFound } from '../utils/errors.ts';
import { describeAccess, newAccessToken } from './access.service.ts';
import { audit } from './audit.service.ts';
import { messages, notify } from './notifications.service.ts';

type VisitRow = typeof visits.$inferSelect;
const iso = (date: Date | null) => date?.toISOString() ?? null;

// Names are written out because Drizzle drops table prefixes here, and a bare "id" would mean alerts.id.
const openReports = sql<number>`(select count(*)::int from alerts a where a.visit_id = visits.id and a.status <> 'reviewed')`;
const newReports = sql<number>`(select count(*)::int from alerts a where a.visit_id = visits.id and a.status = 'submitted')`;

const portalOpened = sql<boolean>`exists (select 1 from patient_sessions p where p.visit_id = visits.id)`;

function toStaffVisit({ visit, open, fresh, opened }: { visit: VisitRow; open: number; fresh: number; opened: boolean }): StaffVisit {
  return {
    id: visit.id,
    publicVisitNumber: visit.publicVisitNumber,
    status: visit.currentStatus,
    priority: visit.staffAssignedPriority,
    waitingArea: visit.waitingArea,
    assignedRoom: visit.assignedRoom,
    registeredAt: visit.registeredAt.toISOString(),
    waitingStartedAt: iso(visit.waitingStartedAt),
    calledAt: iso(visit.calledAt),
    completedAt: iso(visit.completedAt),
    updatedAt: visit.updatedAt.toISOString(),
    tokenActive: visit.accessTokenHash !== null && visit.tokenExpiry > new Date(),
    portalOpened: opened,
    openReports: open,
    newReports: fresh,
  };
}

const selectStaffVisits = (where: SQL | undefined) =>
  db.select({ visit: visits, open: openReports, fresh: newReports, opened: portalOpened }).from(visits).where(where).orderBy(desc(visits.registeredAt)).limit(200);

export async function getStaffVisit(id: number): Promise<StaffVisit> {
  const [row] = await selectStaffVisits(eq(visits.id, id));
  if (!row) throw notFound('Visit');
  return toStaffVisit(row);
}

export async function lockVisit(tx: Tx, id: number): Promise<VisitRow> {
  const [visit] = await tx.select().from(visits).where(eq(visits.id, id)).for('update');
  if (!visit) throw notFound('Visit');
  return visit;
}

async function lockActiveVisit(tx: Tx, id: number) {
  const visit = await lockVisit(tx, id);
  if (visit.currentStatus === 'completed') throw new AppError(409, 'VISIT_COMPLETED', 'This visit is already completed');
  return visit;
}

export async function listVisits(filter: z.infer<typeof listVisitsSchema>): Promise<VisitList> {
  const { search, status, area } = filter;
  const where = and(
    status === 'active' ? ne(visits.currentStatus, 'completed') : status === 'all' ? undefined : eq(visits.currentStatus, status),
    area && eq(visits.waitingArea, area),
    search ? ilike(visits.publicVisitNumber, `%${search.replace(/[\\%_]/g, '\\$&')}%`) : undefined,
  );
  const [rows, summary] = await Promise.all([selectStaffVisits(where), nurseSummary()]);
  return { visits: rows.map(toStaffVisit), summary, serverTime: new Date().toISOString() };
}

/** Always covers the whole department, whatever filter the table is using. */
async function nurseSummary(): Promise<NurseSummary> {
  const [[v], [a], [c]] = await Promise.all([
    db.select({
      active: sql<number>`count(*) filter (where ${visits.currentStatus} <> 'completed')::int`,
      waiting: sql<number>`count(*) filter (where ${visits.currentStatus} = 'waiting')::int`,
    }).from(visits),
    db.select({
      pendingReports: sql<number>`count(*) filter (where ${alerts.status} = 'submitted')::int`,
      acknowledgedReports: sql<number>`count(*) filter (where ${alerts.status} in ('acknowledged', 'under_review'))::int`,
    }).from(alerts),
    db.select({ recentlyCalled: sql<number>`count(distinct ${callEvents.visitId})::int` })
      .from(callEvents)
      .where(gt(callEvents.createdAt, new Date(Date.now() - 30 * 60_000))),
  ]);
  return { ...v!, ...a!, ...c! };
}

export async function createVisit(input: z.infer<typeof createVisitSchema>, userId: number): Promise<VisitAccess> {
  const { token, ...access } = newAccessToken();
  const now = new Date();
  const id = await db.transaction(async (tx) => {
    const [visit] = await tx
      .insert(visits)
      .values({
        ...access,
        publicVisitNumber: sql`'ER-' || nextval(${visitNumberSequence.seqName!}::regclass)`,
        currentStatus: input.status,
        staffAssignedPriority: input.priority,
        waitingArea: input.waitingArea,
        registeredAt: now,
        waitingStartedAt: input.status === 'waiting' ? now : null,
        updatedAt: now,
      })
      .returning({ id: visits.id });
    const visitId = visit!.id;
    // Starting at "waiting" means staff confirmed the earlier stages already happened.
    const passed = VISIT_STATUSES.slice(0, VISIT_STATUSES.indexOf(input.status) + 1);
    await tx.insert(statusUpdates).values(
      passed.map((newStatus, i) => ({ visitId, previousStatus: passed[i - 1] ?? null, newStatus, updatedBy: userId, createdAt: now })),
    );
    await audit(tx, { userId, visitId, action: 'visit.created', entityType: 'visit', entityId: visitId, details: { status: input.status } });
    return visitId;
  });
  return describeAccess(id, token, access.tokenExpiry);
}

/** Records the change everywhere it matters. Does nothing if the visit is already in that stage. */
async function moveTo(tx: Tx, visit: VisitRow, status: VisitStatus, userId: number, extra: Partial<VisitRow> = {}) {
  const now = new Date();
  await tx.update(visits).set({ ...extra, currentStatus: status, updatedAt: now }).where(eq(visits.id, visit.id));
  if (visit.currentStatus === status) return;
  await tx.insert(statusUpdates).values({ visitId: visit.id, previousStatus: visit.currentStatus, newStatus: status, updatedBy: userId, createdAt: now });
  await audit(tx, {
    userId, visitId: visit.id, action: 'visit.status', entityType: 'visit', entityId: visit.id,
    details: { from: visit.currentStatus, to: status },
  });
}

export async function updateStatus(id: number, status: VisitStatus, userId: number): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, id);
    // Returning to the waiting room keeps the original start, so the full wait stays visible to staff.
    const waiting = status === 'waiting' ? { waitingStartedAt: visit.waitingStartedAt ?? new Date(), calledAt: null, assignedRoom: null } : {};
    if (visit.currentStatus !== status) await moveTo(tx, visit, status, userId, waiting);
  });
  return getStaffVisit(id);
}

export async function updatePriority(id: number, priority: number | null, userId: number): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, id);
    if (visit.staffAssignedPriority === priority) return;
    // updatedAt is left alone: patients see it, and it would hint that their priority changed.
    await tx.update(visits).set({ staffAssignedPriority: priority }).where(eq(visits.id, id));
    await audit(tx, {
      userId, visitId: id, action: 'visit.priority', entityType: 'visit', entityId: id,
      details: { from: visit.staffAssignedPriority, to: priority },
    });
  });
  return getStaffVisit(id);
}

export async function updateLocation(id: number, input: z.infer<typeof updateLocationSchema>, userId: number): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, id);
    const area = input.waitingArea === undefined ? visit.waitingArea : input.waitingArea;
    const room = input.assignedRoom === undefined ? visit.assignedRoom : input.assignedRoom;
    if (area === visit.waitingArea && room === visit.assignedRoom) return;
    await tx.update(visits).set({ waitingArea: area, assignedRoom: room, updatedAt: new Date() }).where(eq(visits.id, id));
    if (area && area !== visit.waitingArea) await notify(tx, id, 'area_changed', messages.areaChanged(area));
    await audit(tx, { userId, visitId: id, action: 'visit.location', entityType: 'visit', entityId: id, details: { area, room } });
  });
  return getStaffVisit(id);
}

export async function callPatient(id: number, room: number, userId: number): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, id);
    const [last] = await tx.select().from(callEvents).where(eq(callEvents.visitId, id)).orderBy(desc(callEvents.id)).limit(1);
    // A double click must not announce the patient twice. Calling again later is allowed.
    const doubleClick = visit.currentStatus === 'called' && last?.roomNumber === room && Date.now() - last.createdAt.getTime() < 5_000;
    if (doubleClick) return;
    await moveTo(tx, visit, 'called', userId, { assignedRoom: room, calledAt: visit.calledAt ?? new Date() });
    await tx.insert(callEvents).values({ visitId: id, publicVisitNumber: visit.publicVisitNumber, roomNumber: room, calledBy: userId });
    await notify(tx, id, 'called', messages.called(room));
    await audit(tx, { userId, visitId: id, action: 'visit.called', entityType: 'visit', entityId: id, details: { room } });
  });
  return getStaffVisit(id);
}

/** The patient did not come. They go back to waiting; closing the visit stays a separate staff decision. */
export async function recordNoResponse(id: number, userId: number): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, id);
    if (visit.currentStatus !== 'called') throw new AppError(409, 'NOT_CALLED', 'This patient is not currently called');
    await moveTo(tx, visit, 'waiting', userId, { waitingStartedAt: visit.waitingStartedAt ?? new Date(), calledAt: null, assignedRoom: null });
    // Otherwise the unanswered call would pop up again, with the old room, after the next call.
    await tx.update(notifications).set({ readAt: new Date() })
      .where(and(eq(notifications.visitId, id), eq(notifications.notificationType, 'called'), isNull(notifications.readAt)));
    await audit(tx, { userId, visitId: id, action: 'visit.no_response', entityType: 'visit', entityId: id, details: { room: visit.assignedRoom } });
  });
  return getStaffVisit(id);
}

export async function completeVisit(id: number, userId: number): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, id);
    const [open] = await tx.select({ id: alerts.id }).from(alerts).where(and(eq(alerts.visitId, id), ne(alerts.status, 'reviewed'))).limit(1);
    if (open) throw new AppError(409, 'OPEN_REPORTS', 'Review the open condition reports before completing this visit');
    await moveTo(tx, visit, 'completed', userId, { completedAt: new Date() });
  });
  return getStaffVisit(id);
}

/** Lists each field by hand so new columns can never leak to patients by accident. */
export async function getPatientVisit(id: number): Promise<PatientVisit> {
  const [row] = await db.select({ visit: visits, feedbackId: feedback.id }).from(visits).leftJoin(feedback, eq(feedback.visitId, visits.id)).where(eq(visits.id, id));
  if (!row) throw notFound('Visit');
  const { visit } = row;
  return {
    publicVisitNumber: visit.publicVisitNumber,
    status: visit.currentStatus,
    waitingArea: visit.waitingArea,
    assignedRoom: visit.assignedRoom,
    registeredAt: visit.registeredAt.toISOString(),
    updatedAt: visit.updatedAt.toISOString(),
    feedbackGiven: row.feedbackId !== null,
    serverTime: new Date().toISOString(),
  };
}

export async function getJourney(id: number): Promise<JourneyStage[]> {
  const [visit] = await db.select({ status: visits.currentStatus }).from(visits).where(eq(visits.id, id));
  if (!visit) throw notFound('Visit');
  const updates = await db
    .select({ status: statusUpdates.newStatus, at: statusUpdates.createdAt })
    .from(statusUpdates)
    .where(eq(statusUpdates.visitId, id))
    .orderBy(statusUpdates.id);
  const reached = new Map(updates.map((u) => [u.status, u.at.toISOString()]));
  const currentIndex = VISIT_STATUSES.indexOf(visit.status);

  return VISIT_STATUSES.map((status, index) => {
    const at = reached.get(status) ?? null;
    if (status === visit.status) return { status, state: 'current', at };
    // Tests stay done when the patient returns to the examination room afterwards.
    if (at && (index < currentIndex || status === 'additional_tests')) return { status, state: 'completed', at };
    return { status, state: index < currentIndex ? 'skipped' : 'upcoming', at: null };
  });
}
