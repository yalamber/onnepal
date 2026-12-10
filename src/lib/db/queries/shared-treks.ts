import { and, count, desc, eq } from 'drizzle-orm';
import { trekSuggestions } from '../schema';
import type { Database } from '../index';
import { sharedTrekSlug, type SharedTrekStats, type SharedTrekStatus } from '@/lib/treks/shared';

const now = () => Math.floor(Date.now() / 1000);

/** True when the table has not been created yet (code deployed before the migration). */
export function sharedTreksMissing(err: unknown): boolean {
  for (let e: unknown = err, depth = 0; e instanceof Error && depth < 5; e = e.cause, depth++) {
    if (/no such table: trek_suggestions\b/.test(e.message)) return true;
  }
  return false;
}

export interface SharedTrek {
  id: string;
  slug: string;
  name: string;
  note: string | null;
  lengthM: number;
  pointCount: number;
  status: SharedTrekStatus;
  createdAt: number;
  reviewedAt: number | null;
  /** The name the trek is credited to: the member's display name when they sent it. */
  by: string;
  stats: SharedTrekStats | null;
}

const columns = {
  id: trekSuggestions.id,
  slug: trekSuggestions.slug,
  name: trekSuggestions.name,
  note: trekSuggestions.note,
  lengthM: trekSuggestions.lengthM,
  pointCount: trekSuggestions.pointCount,
  status: trekSuggestions.status,
  createdAt: trekSuggestions.createdAt,
  reviewedAt: trekSuggestions.reviewedAt,
  stats: trekSuggestions.stats,
  by: trekSuggestions.creditName,
};

type Row = { [K in keyof typeof columns]: unknown } & { geometry?: unknown };

function shape<T extends Row>(r: T): SharedTrek & (T extends { geometry: unknown } ? { geometry: string } : unknown) {
  let stats: SharedTrekStats | null = null;
  try {
    stats = typeof r.stats === 'string' ? (JSON.parse(r.stats) as SharedTrekStats) : null;
  } catch {
    stats = null;
  }
  return { ...r, stats, by: (r.by as string | null) || 'a member', status: r.status as SharedTrekStatus } as never;
}

export async function countPendingSuggestions(db: Database, userId: string): Promise<number> {
  const rows = await db.select({ c: count() }).from(trekSuggestions).where(and(eq(trekSuggestions.userId, userId), eq(trekSuggestions.status, 'pending')));
  return Number(rows[0]?.c ?? 0);
}

export async function createSuggestion(
  db: Database,
  userId: string,
  input: { name: string; note: string; creditName: string; geometry: string; pointCount: number; lengthM: number },
): Promise<{ id: string; slug: string }> {
  const id = crypto.randomUUID();
  const slug = sharedTrekSlug(input.name, id);
  const t = now();
  await db.insert(trekSuggestions).values({ id, userId, slug, ...input, note: input.note || null, status: 'pending', createdAt: t, agreedAt: t });
  return { id, slug };
}

/** The member's own suggestions, newest first. */
export async function listOwnSuggestions(db: Database, userId: string): Promise<SharedTrek[]> {
  const rows = await db.select(columns).from(trekSuggestions)
    .where(eq(trekSuggestions.userId, userId)).orderBy(desc(trekSuggestions.createdAt));
  return rows.map((r) => shape(r));
}

/** Returns false when it is not the member's. Withdrawing an approved trek takes its page down. */
export async function deleteOwnSuggestion(db: Database, userId: string, id: string): Promise<boolean> {
  const rows = await db.delete(trekSuggestions).where(and(eq(trekSuggestions.id, id), eq(trekSuggestions.userId, userId))).returning({ id: trekSuggestions.id });
  return rows.length > 0;
}

/** For the admin queue: every suggestion with the given status, with its line. */
export async function listSuggestionsByStatus(db: Database, status: SharedTrekStatus): Promise<Array<SharedTrek & { geometry: string }>> {
  const rows = await db.select({ ...columns, geometry: trekSuggestions.geometry }).from(trekSuggestions)
    .where(eq(trekSuggestions.status, status)).orderBy(desc(trekSuggestions.createdAt)).limit(30);
  return rows.map((r) => shape(r));
}

/** Set the outcome of a review. Returns the row's owner, details and previous status for the notification, or null if not found. */
export async function reviewSuggestion(
  db: Database,
  id: string,
  adminId: string,
  status: 'approved' | 'rejected',
  stats: SharedTrekStats | null,
): Promise<{ userId: string; name: string; slug: string; was: SharedTrekStatus } | null> {
  const before = await db.select({ status: trekSuggestions.status }).from(trekSuggestions).where(eq(trekSuggestions.id, id)).limit(1);
  if (!before[0]) return null;
  const rows = await db
    .update(trekSuggestions)
    .set({ status, reviewedAt: now(), reviewedBy: adminId, ...(stats ? { stats: JSON.stringify(stats) } : {}) })
    .where(eq(trekSuggestions.id, id))
    .returning({ userId: trekSuggestions.userId, name: trekSuggestions.name, slug: trekSuggestions.slug });
  return rows[0] ? { ...rows[0], was: before[0].status as SharedTrekStatus } : null;
}

/** An approved trek by its address, with its line; null when absent or not approved. */
export async function getApprovedTrek(db: Database, slug: string): Promise<(SharedTrek & { geometry: string }) | null> {
  const rows = await db.select({ ...columns, geometry: trekSuggestions.geometry }).from(trekSuggestions)
    .where(and(eq(trekSuggestions.slug, slug), eq(trekSuggestions.status, 'approved'))).limit(1);
  return rows[0] ? shape(rows[0]) : null;
}

/** Approved treks for the public list, longest first. Empty if the table is not there yet. */
export async function listApprovedTreks(db: Database): Promise<SharedTrek[]> {
  try {
    const rows = await db.select(columns).from(trekSuggestions)
      .where(eq(trekSuggestions.status, 'approved')).orderBy(desc(trekSuggestions.lengthM)).limit(500);
    return rows.map((r) => shape(r));
  } catch (err) {
    if (!sharedTreksMissing(err)) console.error('[shared treks] list failed', err);
    return [];
  }
}
