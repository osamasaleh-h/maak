import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, index, integer, jsonb, pgEnum, pgSequence, pgTable, primaryKey, serial, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { ALERT_STATUSES, FEEDBACK_CATEGORIES, HOSPITAL_STATUSES, LOCATION_TYPES, NOTIFICATION_TYPES, USER_ROLES, VISIT_STATUSES, LEGACY_WAITING_AREAS } from './constants.ts';

export const userRole = pgEnum('user_role', USER_ROLES);
export const visitStatus = pgEnum('visit_status', VISIT_STATUSES);
export const alertStatus = pgEnum('alert_status', ALERT_STATUSES);
export const waitingArea = pgEnum('waiting_area', LEGACY_WAITING_AREAS);
export const notificationType = pgEnum('notification_type', NOTIFICATION_TYPES);
export const locationType = pgEnum('location_type', LOCATION_TYPES);
export const feedbackCategory = pgEnum('feedback_category', FEEDBACK_CATEGORIES);

const time = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => time('created_at').notNull().defaultNow();

/** No longer used: each hospital counts its own visits in `hospitals.next_visit_number`. */
export const visitNumberSequence = pgSequence('visit_number_seq', { startWith: 101 });

export const hospitalStatus = pgEnum('hospital_status', HOSPITAL_STATUSES);

export const hospitals = pgTable('hospitals', {
  id: serial('id').primaryKey(),
  /** Used in the display address, so it never changes. */
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  status: hospitalStatus('status').notNull().default('trial'),
  /** One of the drawings in shared/floor-plans.ts. */
  floorPlan: text('floor_plan').notNull(),
  contactAr: text('contact_ar').notNull(),
  contactEn: text('contact_en').notNull(),
  nextVisitNumber: integer('next_visit_number').notNull().default(101),
  createdAt: createdAt(),
}, (t) => [check('hospital_code_format', sql`${t.code} ~ '^[a-z0-9-]{2,20}$'`)]);

const place = () => ({
  id: serial('id').primaryKey(),
  hospitalId: integer('hospital_id').notNull().references(() => hospitals.id),
  /** The place it has on the floor plan. null when it is not drawn there. */
  mapKey: text('map_key'),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  active: boolean('active').notNull().default(true),
});
// Unique with the hospital so that a visit can only point to a place in its own hospital.
export const rooms = pgTable('rooms', place(), (t) => [unique().on(t.hospitalId, t.id), unique().on(t.hospitalId, t.mapKey)]);
export const waitingAreas = pgTable('waiting_areas', place(), (t) => [unique().on(t.hospitalId, t.id), unique().on(t.hospitalId, t.mapKey)]);

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRole('role').notNull(),
  /** null only for super administrators, who belong to no hospital. */
  hospitalId: integer('hospital_id').references(() => hospitals.id),
  createdAt: createdAt(),
}, (t) => [
  // Compared as text: a new enum value cannot be used in the transaction that adds it.
  check('user_hospital', sql`(${t.role}::text = 'super_admin') = (${t.hospitalId} is null)`),
]);

/** id is the SHA-256 of the cookie value, so a leaked table cannot be replayed. */
export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiry: time('expiry').notNull(),
}, (t) => [index().on(t.userId)]);

export const visits = pgTable('visits', {
  id: serial('id').primaryKey(),
  hospitalId: integer('hospital_id').notNull().references(() => hospitals.id),
  /** Unique inside one hospital. */
  publicVisitNumber: text('public_visit_number').notNull(),
  /** null once revoked. */
  accessTokenHash: text('access_token_hash').unique(),
  tokenExpiry: time('token_expiry').notNull(),
  currentStatus: visitStatus('current_status').notNull().default('registered'),
  staffAssignedPriority: integer('staff_assigned_priority'),
  /** What the patient says brought them, for nurses of the same hospital only. Not a diagnosis. null on older visits. */
  visitReason: text('visit_reason'),
  /** Set by a nurse only: whether the patient's phone offers "My condition has changed". */
  reportEnabled: boolean('report_enabled').notNull().default(true),
  waitingAreaId: integer('waiting_area_id'),
  roomId: integer('room_id'),
  /** Values from before hospitals had their own places. Kept, but never read or written. */
  legacyWaitingArea: waitingArea('waiting_area'),
  legacyAssignedRoom: integer('assigned_room'),
  registeredAt: time('registered_at').notNull().defaultNow(),
  waitingStartedAt: time('waiting_started_at'),
  calledAt: time('called_at'),
  completedAt: time('completed_at'),
  updatedAt: time('updated_at').notNull().defaultNow(),
}, (t) => [
  index().on(t.currentStatus),
  index().on(t.registeredAt),
  check('priority_range', sql`${t.staffAssignedPriority} between 1 and 5`),
  unique().on(t.hospitalId, t.publicVisitNumber),
  foreignKey({ name: 'visits_own_room_fk', columns: [t.hospitalId, t.roomId], foreignColumns: [rooms.hospitalId, rooms.id] }),
  foreignKey({ name: 'visits_own_waiting_area_fk', columns: [t.hospitalId, t.waitingAreaId], foreignColumns: [waitingAreas.hospitalId, waitingAreas.id] }),
]);

export const patientSessions = pgTable('patient_sessions', {
  id: text('id').primaryKey(),
  visitId: integer('visit_id').notNull().references(() => visits.id, { onDelete: 'cascade' }),
  expiry: time('expiry').notNull(),
}, (t) => [index().on(t.visitId)]);

export const alerts = pgTable('alerts', {
  id: serial('id').primaryKey(),
  visitId: integer('visit_id').notNull().references(() => visits.id, { onDelete: 'cascade' }),
  /** Chosen by the phone, so retrying after a network failure cannot create a second report. */
  clientRequestId: uuid('client_request_id').notNull(),
  status: alertStatus('status').notNull().default('submitted'),
  submittedAt: time('submitted_at').notNull().defaultNow(),
  acknowledgedAt: time('acknowledged_at'),
  acknowledgedBy: integer('acknowledged_by').references(() => users.id),
  reviewStartedAt: time('review_started_at'),
  reviewedAt: time('reviewed_at'),
  reviewedBy: integer('reviewed_by').references(() => users.id),
}, (t) => [unique().on(t.visitId, t.clientRequestId), index().on(t.status)]);

export const statusUpdates = pgTable('status_updates', {
  id: serial('id').primaryKey(),
  visitId: integer('visit_id').notNull().references(() => visits.id, { onDelete: 'cascade' }),
  previousStatus: visitStatus('previous_status'),
  newStatus: visitStatus('new_status').notNull(),
  updatedBy: integer('updated_by').references(() => users.id),
  createdAt: createdAt(),
}, (t) => [index().on(t.visitId)]);

export const callEvents = pgTable('call_events', {
  id: serial('id').primaryKey(),
  visitId: integer('visit_id').notNull().references(() => visits.id, { onDelete: 'cascade' }),
  publicVisitNumber: text('public_visit_number').notNull(),
  roomId: integer('room_id').notNull().references(() => rooms.id),
  /** The name at the time of the call, so renaming a room does not rewrite history. */
  roomNameAr: text('room_name_ar').notNull(),
  roomNameEn: text('room_name_en').notNull(),
  /** From before rooms had names. Kept, but never read or written. */
  legacyRoomNumber: integer('room_number'),
  calledBy: integer('called_by').references(() => users.id),
  createdAt: createdAt(),
}, (t) => [index().on(t.createdAt), index().on(t.visitId)]);

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  visitId: integer('visit_id').notNull().references(() => visits.id, { onDelete: 'cascade' }),
  notificationType: notificationType('notification_type').notNull(),
  messageAr: text('message_ar').notNull(),
  messageEn: text('message_en').notNull(),
  createdAt: createdAt(),
  readAt: time('read_at'),
}, (t) => [index().on(t.visitId)]);

export const feedback = pgTable('feedback', {
  id: serial('id').primaryKey(),
  visitId: integer('visit_id').notNull().unique().references(() => visits.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  category: feedbackCategory('category'),
  createdAt: createdAt(),
}, (t) => [check('rating_range', sql`${t.rating} between 1 and 5`)]);

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  /** null when the patient performed the action. */
  userId: integer('user_id').references(() => users.id),
  visitId: integer('visit_id').references(() => visits.id, { onDelete: 'cascade' }),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: integer('entity_id'),
  details: jsonb('details').$type<Record<string, string | number | null>>(),
  createdAt: createdAt(),
}, (t) => [index().on(t.visitId)]);

export const hospitalLocations = pgTable('hospital_locations', {
  id: text('id').primaryKey(),
  locationNameAr: text('location_name_ar').notNull(),
  locationNameEn: text('location_name_en').notNull(),
  locationType: locationType('location_type').notNull(),
  mapCoordinates: jsonb('map_coordinates').$type<{ x: number; y: number }>().notNull(),
});

export const hospitalEdges = pgTable('hospital_edges', {
  fromId: text('from_id').notNull().references(() => hospitalLocations.id, { onDelete: 'cascade' }),
  toId: text('to_id').notNull().references(() => hospitalLocations.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.fromId, t.toId] })]);

export const faq = pgTable('faq', {
  id: serial('id').primaryKey(),
  questionAr: text('question_ar').notNull(),
  questionEn: text('question_en').notNull(),
  answerAr: text('answer_ar').notNull(),
  answerEn: text('answer_en').notNull(),
  category: text('category').notNull(),
  keywords: text('keywords').array().notNull().default(sql`'{}'::text[]`),
});
