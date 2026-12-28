import { z } from 'zod';
import { EXAM_ROOMS, FEEDBACK_CATEGORIES, INITIAL_STATUSES, SETTABLE_STATUSES, VISIT_STATUSES, WAITING_AREAS } from './constants.ts';

const waitingArea = z.enum(WAITING_AREAS);
const room = z.number().int().min(1).max(EXAM_ROOMS.length);
const priority = z.number().int().min(1).max(5).nullable();

export const loginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(200),
});

export const createVisitSchema = z.object({
  status: z.enum(INITIAL_STATUSES).default('waiting'),
  waitingArea: waitingArea.nullable().default(null),
  priority: priority.default(null),
});

export const listVisitsSchema = z.object({
  search: z.string().trim().max(20).optional(),
  status: z.enum(['active', 'all', ...VISIT_STATUSES]).default('active'),
  area: waitingArea.optional(),
});

export const updateStatusSchema = z.object({ status: z.enum(SETTABLE_STATUSES) });
export const updatePrioritySchema = z.object({ priority });
export const updateLocationSchema = z
  .object({ waitingArea: waitingArea.nullable().optional(), assignedRoom: room.nullable().optional() })
  .refine((v) => v.waitingArea !== undefined || v.assignedRoom !== undefined, 'Nothing to update');
export const callSchema = z.object({ room });

export const patientAccessSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
export const submitAlertSchema = z.object({ clientRequestId: z.uuid() });
/** Strict, so nothing beyond these two choices can be sent, such as written comments. */
export const feedbackSchema = z.strictObject({ rating: z.number().int().min(1).max(5), category: z.enum(FEEDBACK_CATEGORIES).nullable().default(null) });
/** "Up to" the newest one the patient has seen, so one that arrives meanwhile stays unread. */
export const readNotificationsSchema = z.object({ upToId: z.number().int().positive().max(2_147_483_647) });
export const idSchema = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });
