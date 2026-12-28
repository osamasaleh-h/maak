import { and, desc, eq } from 'drizzle-orm';
import { auditLogs, users, visits } from '../../shared/schema.ts';
import type { HistoryEntry } from '../../shared/types.ts';
import { db, type Tx } from '../database/db.ts';
import { notFound } from '../utils/errors.ts';

type AuditEntry = {
  userId: number | null;
  visitId?: number;
  action: string;
  entityType: 'visit' | 'alert' | 'user' | 'system' | 'hospital' | 'room' | 'waiting_area';
  entityId?: number;
  details?: Record<string, string | number | null>;
};

export async function audit(tx: Tx | typeof db, entry: AuditEntry) {
  await tx.insert(auditLogs).values(entry);
}

export async function visitHistory(hospitalId: number, visitId: number): Promise<HistoryEntry[]> {
  const [visit] = await db.select({ id: visits.id }).from(visits).where(and(eq(visits.id, visitId), eq(visits.hospitalId, hospitalId)));
  if (!visit) throw notFound('Visit');
  const rows = await db
    .select({ id: auditLogs.id, action: auditLogs.action, details: auditLogs.details, username: users.username, createdAt: auditLogs.createdAt })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.userId))
    .where(eq(auditLogs.visitId, visitId))
    .orderBy(desc(auditLogs.id));
  return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
}
