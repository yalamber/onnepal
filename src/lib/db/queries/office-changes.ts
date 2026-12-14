import { and, count, desc, eq } from 'drizzle-orm';
import { officeChanges } from '../schema';
import type { Database } from '../index';
import type { Change, ChangeStatus, CleanChange } from '@/lib/offices/changes';

const now = () => Math.floor(Date.now() / 1000);

/** True when the table has not been created yet (code deployed before the migration). */
export function officeChangesMissing(err: unknown): boolean {
  for (let e: unknown = err, depth = 0; e instanceof Error && depth < 5; e = e.cause, depth++) {
    if (/no such table: office_changes\b/.test(e.message)) return true;
  }
  return false;
}

const changeColumns = {
  id: officeChanges.id,
  kind: officeChanges.kind,
  reason: officeChanges.reason,
  personEn: officeChanges.personEn,
  personNe: officeChanges.personNe,
  party: officeChanges.party,
  date: officeChanges.date,
  sourceUrl: officeChanges.sourceUrl,
  sourceSite: officeChanges.sourceSite,
  note: officeChanges.note,
  createdAt: officeChanges.createdAt,
};
const fullColumns = { ...changeColumns, office: officeChanges.office, status: officeChanges.status, by: officeChanges.creditName };

export type OwnChange = Change & { office: string; status: ChangeStatus; by: string };
const asChange = <T extends { kind: string }>(r: T) => r as T & { kind: Change['kind'] };

/** The approved changes for an office. Empty when the table is not there yet; other failures throw. */
export async function listApprovedChanges(db: Database, office: string): Promise<Change[]> {
  try {
    const rows = await db.select(changeColumns).from(officeChanges)
      .where(and(eq(officeChanges.office, office), eq(officeChanges.status, 'approved'))).limit(200);
    return rows.map(asChange);
  } catch (err) {
    if (officeChangesMissing(err)) return [];
    throw err;
  }
}

/** Every approved change, by office: for the overview and the download. */
export async function approvedChangesByOffice(db: Database): Promise<Map<string, Change[]>> {
  try {
    const rows = await db.select({ ...changeColumns, office: officeChanges.office }).from(officeChanges).where(eq(officeChanges.status, 'approved')).limit(20_000);
    const map = new Map<string, Change[]>();
    for (const r of rows) {
      const list = map.get(r.office) ?? [];
      list.push(asChange(r));
      map.set(r.office, list);
    }
    return map;
  } catch (err) {
    if (officeChangesMissing(err)) return new Map();
    throw err;
  }
}

export async function countPendingChanges(db: Database, userId: string): Promise<number> {
  const rows = await db.select({ c: count() }).from(officeChanges).where(and(eq(officeChanges.userId, userId), eq(officeChanges.status, 'pending')));
  return Number(rows[0]?.c ?? 0);
}

export async function createChange(db: Database, userId: string, office: string, creditName: string, c: CleanChange): Promise<{ id: string }> {
  const id = crypto.randomUUID();
  const t = now();
  await db.insert(officeChanges).values({ id, userId, office, ...c, creditName, agreedAt: t, status: 'pending', createdAt: t });
  return { id };
}

/** The member's own suggestions, newest first. */
export async function listOwnChanges(db: Database, userId: string): Promise<OwnChange[]> {
  const rows = await db.select(fullColumns).from(officeChanges).where(eq(officeChanges.userId, userId)).orderBy(desc(officeChanges.createdAt)).limit(100);
  return rows.map((r) => ({ ...asChange(r), status: r.status as ChangeStatus }));
}

/** Withdraw one of your own while it waits. False when it is not the member's or no longer waiting. */
export async function deleteOwnPendingChange(db: Database, userId: string, id: string): Promise<boolean> {
  // One statement, so an approval landing in between cannot be deleted with it.
  const rows = await db.delete(officeChanges)
    .where(and(eq(officeChanges.id, id), eq(officeChanges.userId, userId), eq(officeChanges.status, 'pending')))
    .returning({ id: officeChanges.id });
  return rows.length > 0;
}

/** For the admin queue: suggestions with the given status, newest first. */
export async function listChangesByStatus(db: Database, status: ChangeStatus): Promise<OwnChange[]> {
  const rows = await db.select(fullColumns).from(officeChanges).where(eq(officeChanges.status, status)).orderBy(desc(officeChanges.createdAt)).limit(200);
  return rows.map((r) => ({ ...asChange(r), status: r.status as ChangeStatus }));
}

/** A suggestion's office and status, or null when there is no such suggestion. */
export async function changeOfficeAndStatus(db: Database, id: string): Promise<{ office: string; status: ChangeStatus } | null> {
  const rows = await db.select({ office: officeChanges.office, status: officeChanges.status }).from(officeChanges).where(eq(officeChanges.id, id)).limit(1);
  return rows[0] ? { office: rows[0].office, status: rows[0].status as ChangeStatus } : null;
}

/** Set the outcome of a review; what the notification needs, or null if not found. */
export async function reviewChange(db: Database, id: string, adminId: string, status: 'approved' | 'rejected'): Promise<{ userId: string; office: string } | null> {
  const rows = await db.update(officeChanges).set({ status, reviewedAt: now(), reviewedBy: adminId }).where(eq(officeChanges.id, id))
    .returning({ userId: officeChanges.userId, office: officeChanges.office });
  return rows[0] ?? null;
}
