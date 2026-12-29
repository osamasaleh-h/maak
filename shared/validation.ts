import { z } from 'zod';
import { FEEDBACK_CATEGORIES, INITIAL_STATUSES, SETTABLE_STATUSES, VISIT_STATUSES, HOSPITAL_STATUSES, REASON_LENGTH } from './constants.ts';
import { FLOOR_PLAN_IDS } from './floor-plans.ts';

/** Whether the place exists, is open and belongs to the hospital is checked against the database. */
const placeId = z.number().int().positive().max(2_147_483_647);
const priority = z.number().int().min(1).max(5).nullable();

export const loginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(200),
});

/** Never put the received text in a message: messages are returned and could be logged. */
const reason = z.string().transform((text) => text.replace(/\s+/g, ' ').trim()).pipe(z.string().min(REASON_LENGTH.min).max(REASON_LENGTH.max).regex(/^\P{Cc}+$/u));

export const createVisitSchema = z.object({
  reason,
  status: z.enum(INITIAL_STATUSES).default('waiting'),
  waitingArea: placeId.nullable().default(null),
  priority: priority.default(null),
  reportEnabled: z.boolean().default(true),
});

export const listVisitsSchema = z.object({
  search: z.string().trim().max(20).optional(),
  status: z.enum(['active', 'all', ...VISIT_STATUSES]).default('active'),
  area: z.coerce.number().pipe(placeId).optional(),
});

export const updateStatusSchema = z.object({ status: z.enum(SETTABLE_STATUSES) });
export const updateReasonSchema = z.object({ reason });
export const updateReportButtonSchema = z.object({ enabled: z.boolean() });
export const updatePrioritySchema = z.object({ priority });
export const updateLocationSchema = z
  .object({ waitingArea: placeId.nullable().optional(), assignedRoom: placeId.nullable().optional() })
  .refine((v) => v.waitingArea !== undefined || v.assignedRoom !== undefined, 'Nothing to update');
export const callSchema = z.object({ room: placeId });
/** Text staff write once and everyone reads. Braces are refused because the interface uses them for its own blanks. */
const plainText = (min: number, max: number) => z.string().transform((text) => text.replace(/\s+/g, ' ').trim()).pipe(z.string().min(min).max(max).regex(/^[^{}<>\p{Cc}]+$/u));
const nameAr = plainText(2, 40);
const nameEn = plainText(2, 40);
export const createPlaceSchema = z.object({ nameAr, nameEn });
export const updatePlaceSchema = z
  .object({ nameAr: nameAr.optional(), nameEn: nameEn.optional(), active: z.boolean().optional() })
  .refine((v) => Object.values(v).some((value) => value !== undefined), 'Nothing to change');
export const updateContactSchema = z.object({ contactAr: plainText(5, 300), contactEn: plainText(5, 300) });
const username = z.string().regex(/^[a-z0-9][a-z0-9._-]{2,29}$/);
const newPassword = z.string().min(10).max(100);
export const registerHospitalSchema = z
  .object({
    nameAr: plainText(3, 60),
    nameEn: plainText(3, 60),
    code: z.string().regex(/^[a-z0-9-]{2,20}$/),
    floorPlan: z.enum(FLOOR_PLAN_IDS),
    admin: z.object({ username, password: newPassword }),
    nurse: z.object({ username, password: newPassword }),
  })
  .refine((v) => v.admin.username !== v.nurse.username, 'The two accounts need different usernames');
export const hospitalStatusSchema = z.object({ status: z.enum(HOSPITAL_STATUSES) });
export const hospitalCodeSchema = z.object({ code: z.string().toLowerCase().regex(/^[a-z0-9-]{2,20}$/) });

export const patientAccessSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
export const submitAlertSchema = z.object({ clientRequestId: z.uuid() });
/** Strict, so nothing beyond these two choices can be sent, such as written comments. */
export const feedbackSchema = z.strictObject({ rating: z.number().int().min(1).max(5), category: z.enum(FEEDBACK_CATEGORIES).nullable().default(null) });
/** "Up to" the newest one the patient has seen, so one that arrives meanwhile stays unread. */
export const readNotificationsSchema = z.object({ upToId: z.number().int().positive().max(2_147_483_647) });
export const idSchema = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });
