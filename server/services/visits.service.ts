import { and, desc, eq, gt, ilike, isNull, ne, sql, type SQL } from 'drizzle-orm';
import type { z } from 'zod';
import { VISIT_STATUSES, type VisitStatus } from '../../shared/constants.ts';
import { messages } from '../../shared/messages.ts';
import { alerts, callEvents, feedback, notifications, rooms, statusUpdates, visits, waitingAreas } from '../../shared/schema.ts';
import type { JourneyStage, NurseSummary, PatientVisit, StaffVisit, VisitAccess, VisitList } from '../../shared/types.ts';
import type { createVisitSchema, listVisitsSchema, updateLocationSchema } from '../../shared/validation.ts';
import { db, type Tx } from '../database/db.ts';
import { AppError, notFound } from '../utils/errors.ts';
import { describeAccess, newAccessToken } from './access.service.ts';
import { audit } from './audit.service.ts';
import { requireOpenPlace, takeVisitNumber, toPlace, type Staff } from './hospitals.service.ts';
import { notify } from './notifications.service.ts';

type VisitRow = typeof visits.$inferSelect;
type RoomRow = typeof rooms.$inferSelect;
const iso = (date: Date | null) => date?.toISOString() ?? null;

// Names are written out because Drizzle drops table prefixes here, and a bare "id" would mean alerts.id.
const openReports = sql<number>`(select count(*)::int from alerts a where a.visit_id = visits.id and a.status <> 'reviewed')`;
const newReports = sql<number>`(select count(*)::int from alerts a where a.visit_id = visits.id and a.status = 'submitted')`;

const portalOpened = sql<boolean>`exists (select 1 from patient_sessions p where p.visit_id = visits.id)`;

type StaffVisitRow = { visit: VisitRow; room: RoomRow | null; area: RoomRow | null; open: number; fresh: number; opened: boolean };
function toStaffVisit({ visit, room, area, open, fresh, opened }: StaffVisitRow): StaffVisit {
  return {
    id: visit.id,
    publicVisitNumber: visit.publicVisitNumber,
    status: visit.currentStatus,
    reason: visit.visitReason,
    reportEnabled: visit.reportEnabled,
    priority: visit.staffAssignedPriority,
    waitingArea: toPlace(area),
    assignedRoom: toPlace(room),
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

/** The hospital is a separate argument so that no caller can forget it. */
const selectStaffVisits = (hospitalId: number, where: SQL | undefined) =>
  db.select({ visit: visits, room: rooms, area: waitingAreas, open: openReports, fresh: newReports, opened: portalOpened }).from(visits)
    .leftJoin(rooms, eq(rooms.id, visits.roomId))
    .leftJoin(waitingAreas, eq(waitingAreas.id, visits.waitingAreaId))
    .where(and(eq(visits.hospitalId, hospitalId), where)).orderBy(desc(visits.registeredAt)).limit(200);

export async function getStaffVisit(hospitalId: number, id: number): Promise<StaffVisit> {
  const [row] = await selectStaffVisits(hospitalId, eq(visits.id, id));
  if (!row) throw notFound('Visit');
  return toStaffVisit(row);
}

/** For patients, whose visit comes from their own session. Staff changes use `lockStaffVisit`. */
export async function lockVisit(tx: Tx, id: number): Promise<VisitRow> {
  const [visit] = await tx.select().from(visits).where(eq(visits.id, id)).for('update');
  if (!visit) throw notFound('Visit');
  return visit;
}

/** A visit of another hospital looks exactly like one that does not exist. */
export async function lockStaffVisit(tx: Tx, staff: Staff, id: number): Promise<VisitRow> {
  const [visit] = await tx.select().from(visits).where(and(eq(visits.id, id), eq(visits.hospitalId, staff.hospitalId))).for('update');
  if (!visit) throw notFound('Visit');
  return visit;
}

async function lockActiveVisit(tx: Tx, staff: Staff, id: number) {
  const visit = await lockStaffVisit(tx, staff, id);
  if (visit.currentStatus === 'completed') throw new AppError(409, 'VISIT_COMPLETED', 'This visit is already completed');
  return visit;
}

export async function listVisits(hospitalId: number, filter: z.infer<typeof listVisitsSchema>): Promise<VisitList> {
  const { search, status, area } = filter;
  const where = and(
    status === 'active' ? ne(visits.currentStatus, 'completed') : status === 'all' ? undefined : eq(visits.currentStatus, status),
    area ? eq(visits.waitingAreaId, area) : undefined,
    search ? ilike(visits.publicVisitNumber, `%${search.replace(/[\\%_]/g, '\\$&')}%`) : undefined,
  );
  const [rows, summary] = await Promise.all([selectStaffVisits(hospitalId, where), nurseSummary(hospitalId)]);
  return { visits: rows.map(toStaffVisit), summary, serverTime: new Date().toISOString() };
}

/** Always covers the whole hospital, whatever filter the table is using. */
async function nurseSummary(hospitalId: number): Promise<NurseSummary> {
  const [[v], [a], [c]] = await Promise.all([
    db.select({
      active: sql<number>`count(*) filter (where ${visits.currentStatus} <> 'completed')::int`,
      waiting: sql<number>`count(*) filter (where ${visits.currentStatus} = 'waiting')::int`,
    }).from(visits).where(eq(visits.hospitalId, hospitalId)),
    db.select({
      pendingReports: sql<number>`count(*) filter (where ${alerts.status} = 'submitted')::int`,
      acknowledgedReports: sql<number>`count(*) filter (where ${alerts.status} in ('acknowledged', 'under_review'))::int`,
    }).from(alerts).innerJoin(visits, eq(visits.id, alerts.visitId)).where(eq(visits.hospitalId, hospitalId)),
    db.select({ recentlyCalled: sql<number>`count(distinct ${callEvents.visitId})::int` })
      .from(callEvents)
      .innerJoin(visits, eq(visits.id, callEvents.visitId))
      .where(and(eq(visits.hospitalId, hospitalId), gt(callEvents.createdAt, new Date(Date.now() - 30 * 60_000)))),
  ]);
  return { ...v!, ...a!, ...c! };
}

export async function createVisit(input: z.infer<typeof createVisitSchema>, staff: Staff): Promise<VisitAccess> {
  const { token, ...access } = newAccessToken();
  const now = new Date();
  const id = await db.transaction(async (tx) => {
    // The hospital is locked before the place everywhere, so two changes can never wait for each other.
    const { publicVisitNumber, status: hospitalStatus } = await takeVisitNumber(tx, staff.hospitalId);
    // Visits already open carry on as normal; only new ones are refused.
    if (hospitalStatus === 'inactive') throw new AppError(409, 'HOSPITAL_INACTIVE', 'This hospital is not registering new visits');
    if (input.waitingArea) await requireOpenPlace(tx, waitingAreas, staff.hospitalId, input.waitingArea);
    const [visit] = await tx
      .insert(visits)
      .values({
        ...access,
        hospitalId: staff.hospitalId,
        publicVisitNumber,
        currentStatus: input.status,
        staffAssignedPriority: input.priority,
        visitReason: input.reason,
        reportEnabled: input.reportEnabled,
        waitingAreaId: input.waitingArea,
        registeredAt: now,
        waitingStartedAt: input.status === 'waiting' ? now : null,
        updatedAt: now,
      })
      .returning({ id: visits.id });
    const visitId = visit!.id;
    // Starting at "waiting" means staff confirmed the earlier stages already happened.
    const passed = VISIT_STATUSES.slice(0, VISIT_STATUSES.indexOf(input.status) + 1);
    await tx.insert(statusUpdates).values(
      passed.map((newStatus, i) => ({ visitId, previousStatus: passed[i - 1] ?? null, newStatus, updatedBy: staff.id, createdAt: now })),
    );
    await audit(tx, { userId: staff.id, visitId, action: 'visit.created', entityType: 'visit', entityId: visitId, details: { status: input.status } });
    if (!input.reportEnabled) await auditReportButton(tx, staff, visitId, false);
    return visitId;
  });
  return describeAccess(staff.hospitalId, id, token, access.tokenExpiry);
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

export async function updateStatus(staff: Staff, id: number, status: VisitStatus): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, staff, id);
    // Returning to the waiting room keeps the original start, so the full wait stays visible to staff.
    const waiting = status === 'waiting' ? { waitingStartedAt: visit.waitingStartedAt ?? new Date(), calledAt: null, roomId: null } : {};
    if (visit.currentStatus !== status) await moveTo(tx, visit, status, staff.id, waiting);
  });
  return getStaffVisit(staff.hospitalId, id);
}

export async function updatePriority(staff: Staff, id: number, priority: number | null): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, staff, id);
    if (visit.staffAssignedPriority === priority) return;
    // updatedAt is left alone: patients see it, and it would hint that their priority changed.
    await tx.update(visits).set({ staffAssignedPriority: priority }).where(eq(visits.id, id));
    await audit(tx, {
      userId: staff.id, visitId: id, action: 'visit.priority', entityType: 'visit', entityId: id,
      details: { from: visit.staffAssignedPriority, to: priority },
    });
  });
  return getStaffVisit(staff.hospitalId, id);
}

/** The history says only that the reason changed. The text itself never enters the audit log. */
export async function updateReason(staff: Staff, id: number, reason: string): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, staff, id);
    if (visit.visitReason === reason) return;
    // updatedAt is left alone: patients see it, and nothing they can see has changed.
    await tx.update(visits).set({ visitReason: reason }).where(eq(visits.id, id));
    await audit(tx, { userId: staff.id, visitId: id, action: 'visit.reason', entityType: 'visit', entityId: id });
  });
  return getStaffVisit(staff.hospitalId, id);
}

const auditReportButton = (tx: Tx, staff: Staff, visitId: number, enabled: boolean) =>
  audit(tx, { userId: staff.id, visitId, action: enabled ? 'visit.report_on' : 'visit.report_off', entityType: 'visit', entityId: visitId });

/** Only decides whether new reports are accepted. Reports already sent, their alarm and their reminders stay as they are. */
export async function updateReportButton(staff: Staff, id: number, enabled: boolean): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, staff, id);
    if (visit.reportEnabled === enabled) return;
    await tx.update(visits).set({ reportEnabled: enabled }).where(eq(visits.id, id));
    await auditReportButton(tx, staff, id, enabled);
  });
  return getStaffVisit(staff.hospitalId, id);
}

/** Names as they were, so the history stays true after a rename. */
const roomDetails = (room: RoomRow | null) => ({ roomAr: room?.nameAr ?? null, roomEn: room?.nameEn ?? null });

export async function updateLocation(staff: Staff, id: number, input: z.infer<typeof updateLocationSchema>): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, staff, id);
    const waitingAreaId = input.waitingArea === undefined ? visit.waitingAreaId : input.waitingArea;
    const roomId = input.assignedRoom === undefined ? visit.roomId : input.assignedRoom;
    if (waitingAreaId === visit.waitingAreaId && roomId === visit.roomId) return;
    const area = waitingAreaId ? await requireOpenPlace(tx, waitingAreas, staff.hospitalId, waitingAreaId) : null;
    const room = roomId ? await requireOpenPlace(tx, rooms, staff.hospitalId, roomId) : null;
    await tx.update(visits).set({ waitingAreaId, roomId, updatedAt: new Date() }).where(eq(visits.id, id));
    if (area && waitingAreaId !== visit.waitingAreaId) await notify(tx, id, 'area_changed', messages.areaChanged(toPlace(area)!.name));
    await audit(tx, {
      userId: staff.id, visitId: id, action: 'visit.location', entityType: 'visit', entityId: id,
      details: { areaAr: area?.nameAr ?? null, areaEn: area?.nameEn ?? null, ...roomDetails(room) },
    });
  });
  return getStaffVisit(staff.hospitalId, id);
}

export async function callPatient(staff: Staff, id: number, roomId: number): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, staff, id);
    const room = await requireOpenPlace(tx, rooms, staff.hospitalId, roomId);
    const [last] = await tx.select().from(callEvents).where(eq(callEvents.visitId, id)).orderBy(desc(callEvents.id)).limit(1);
    // A double click must not announce the patient twice. Calling again later is allowed.
    const doubleClick = visit.currentStatus === 'called' && last?.roomId === roomId && Date.now() - last.createdAt.getTime() < 5_000;
    if (doubleClick) return;
    await moveTo(tx, visit, 'called', staff.id, { roomId, calledAt: visit.calledAt ?? new Date() });
    await tx.insert(callEvents).values({ visitId: id, publicVisitNumber: visit.publicVisitNumber, roomId, roomNameAr: room.nameAr, roomNameEn: room.nameEn, calledBy: staff.id });
    await notify(tx, id, 'called', messages.called(toPlace(room)!.name));
    await audit(tx, { userId: staff.id, visitId: id, action: 'visit.called', entityType: 'visit', entityId: id, details: roomDetails(room) });
  });
  return getStaffVisit(staff.hospitalId, id);
}

/** The patient did not come. They go back to waiting; closing the visit stays a separate staff decision. */
export async function recordNoResponse(staff: Staff, id: number): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, staff, id);
    if (visit.currentStatus !== 'called') throw new AppError(409, 'NOT_CALLED', 'This patient is not currently called');
    const [room] = visit.roomId ? await tx.select().from(rooms).where(eq(rooms.id, visit.roomId)) : [];
    await moveTo(tx, visit, 'waiting', staff.id, { waitingStartedAt: visit.waitingStartedAt ?? new Date(), calledAt: null, roomId: null });
    // Otherwise the unanswered call would pop up again, with the old room, after the next call.
    await tx.update(notifications).set({ readAt: new Date() })
      .where(and(eq(notifications.visitId, id), eq(notifications.notificationType, 'called'), isNull(notifications.readAt)));
    await audit(tx, { userId: staff.id, visitId: id, action: 'visit.no_response', entityType: 'visit', entityId: id, details: roomDetails(room ?? null) });
  });
  return getStaffVisit(staff.hospitalId, id);
}

export async function completeVisit(staff: Staff, id: number): Promise<StaffVisit> {
  await db.transaction(async (tx) => {
    const visit = await lockActiveVisit(tx, staff, id);
    const [open] = await tx.select({ id: alerts.id }).from(alerts).where(and(eq(alerts.visitId, id), ne(alerts.status, 'reviewed'))).limit(1);
    if (open) throw new AppError(409, 'OPEN_REPORTS', 'Review the open condition reports before completing this visit');
    await moveTo(tx, visit, 'completed', staff.id, { completedAt: new Date() });
  });
  return getStaffVisit(staff.hospitalId, id);
}

/** Lists each field by hand so new columns can never leak to patients by accident. */
export async function getPatientVisit(id: number): Promise<PatientVisit> {
  const [row] = await db.select({ visit: visits, feedbackId: feedback.id, room: rooms, area: waitingAreas }).from(visits)
    .leftJoin(feedback, eq(feedback.visitId, visits.id))
    .leftJoin(rooms, eq(rooms.id, visits.roomId))
    .leftJoin(waitingAreas, eq(waitingAreas.id, visits.waitingAreaId))
    .where(eq(visits.id, id));
  if (!row) throw notFound('Visit');
  const { visit } = row;
  return {
    publicVisitNumber: visit.publicVisitNumber,
    status: visit.currentStatus,
    waitingArea: toPlace(row.area),
    assignedRoom: toPlace(row.room),
    registeredAt: visit.registeredAt.toISOString(),
    updatedAt: visit.updatedAt.toISOString(),
    reportEnabled: visit.reportEnabled,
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
