import type { z } from 'zod';
import { feedback } from '../../shared/schema.ts';
import type { feedbackSchema } from '../../shared/validation.ts';
import { db } from '../database/db.ts';
import { AppError } from '../utils/errors.ts';
import { lockVisit } from './visits.service.ts';

/** One rating per completed visit. Kept out of the visit history, so staff do not see who gave which rating. */
export async function submitFeedback(visitId: number, input: z.infer<typeof feedbackSchema>) {
  await db.transaction(async (tx) => {
    const visit = await lockVisit(tx, visitId);
    if (visit.currentStatus !== 'completed') throw new AppError(409, 'VISIT_NOT_COMPLETED', 'Feedback opens when the visit is completed');
    const saved = await tx.insert(feedback).values({ visitId, ...input }).onConflictDoNothing({ target: feedback.visitId }).returning({ id: feedback.id });
    if (saved.length === 0) throw new AppError(409, 'FEEDBACK_EXISTS', 'This visit already has a rating');
  });
}
