import { and, count, desc, eq, inArray, or } from 'drizzle-orm';
import { cityPosts } from '../schema';
import type { Database } from '../index';
import { dropOrphanAnswers, type CityPost, type CityPostDetails, type CityPostKind, type CityPostStatus, type CleanCityPost } from '@/lib/city-posts';

const now = () => Math.floor(Date.now() / 1000);

/** True when the table has not been created yet (code deployed before the migration). */
export function cityPostsMissing(err: unknown): boolean {
  for (let e: unknown = err, depth = 0; e instanceof Error && depth < 5; e = e.cause, depth++) {
    if (/no such table: city_posts\b/.test(e.message)) return true;
  }
  return false;
}

/** What the public gets: no member id, only the name the post is credited to. */
const publicColumns = {
  id: cityPosts.id,
  kind: cityPosts.kind,
  parentId: cityPosts.parentId,
  title: cityPosts.title,
  body: cityPosts.body,
  details: cityPosts.details,
  by: cityPosts.creditName,
  createdAt: cityPosts.createdAt,
};
/** For the member's own list and the admin queue. */
const fullColumns = { ...publicColumns, city: cityPosts.city, status: cityPosts.status };

export type OwnCityPost = CityPost & { city: string; status: CityPostStatus };

function parseDetails(v: unknown): CityPostDetails {
  try {
    const d: unknown = typeof v === 'string' ? JSON.parse(v) : null;
    return d && typeof d === 'object' && !Array.isArray(d) ? (d as CityPostDetails) : {};
  } catch {
    return {};
  }
}

function shape<T extends { details: unknown; by: unknown; kind: unknown }>(r: T) {
  return { ...r, kind: r.kind as CityPostKind, details: parseDetails(r.details), by: (r.by as string | null) || 'a member' };
}

export async function countPendingCityPosts(db: Database, userId: string): Promise<number> {
  const rows = await db.select({ c: count() }).from(cityPosts).where(and(eq(cityPosts.userId, userId), eq(cityPosts.status, 'pending')));
  return Number(rows[0]?.c ?? 0);
}

export async function createCityPost(
  db: Database,
  userId: string,
  city: string,
  creditName: string,
  post: CleanCityPost,
): Promise<{ id: string }> {
  const id = crypto.randomUUID();
  const t = now();
  await db.insert(cityPosts).values({
    id, userId, city, kind: post.kind, parentId: post.parentId, title: post.title, body: post.body,
    details: Object.keys(post.details).length ? JSON.stringify(post.details) : null,
    creditName, agreedAt: t, status: 'pending', createdAt: t,
  });
  return { id };
}

/** True when `id` is a published question on that city's page: the only thing an answer can hang off. */
export async function isApprovedQuestion(db: Database, city: string, id: string): Promise<boolean> {
  const rows = await db.select({ id: cityPosts.id }).from(cityPosts)
    .where(and(eq(cityPosts.id, id), eq(cityPosts.city, city), eq(cityPosts.kind, 'question'), eq(cityPosts.status, 'approved'))).limit(1);
  return rows.length > 0;
}

/** Everything published on a city's page. Empty if the table is not there yet. */
export async function listApprovedCityPosts(db: Database, city: string): Promise<CityPost[]> {
  try {
    const rows = await db.select(publicColumns).from(cityPosts)
      .where(and(eq(cityPosts.city, city), eq(cityPosts.status, 'approved'))).orderBy(desc(cityPosts.createdAt)).limit(300);
    return dropOrphanAnswers(rows.map((r) => shape(r)));
  } catch (err) {
    if (!cityPostsMissing(err)) console.error('[city posts] list failed', err);
    return [];
  }
}

/** The member's own posts, newest first. */
export async function listOwnCityPosts(db: Database, userId: string): Promise<OwnCityPost[]> {
  const rows = await db.select(fullColumns).from(cityPosts).where(eq(cityPosts.userId, userId)).orderBy(desc(cityPosts.createdAt)).limit(100);
  return rows.map((r) => ({ ...shape(r), status: r.status as CityPostStatus }));
}

/**
 * Withdraw one of your own posts, whatever its status. A question takes its
 * answers with it (they would have nothing to hang off). False when it is
 * not the member's.
 */
export async function deleteOwnCityPost(db: Database, userId: string, id: string): Promise<boolean> {
  const own = await db.select({ id: cityPosts.id }).from(cityPosts).where(and(eq(cityPosts.id, id), eq(cityPosts.userId, userId))).limit(1);
  if (!own[0]) return false;
  await db.delete(cityPosts).where(or(eq(cityPosts.id, id), eq(cityPosts.parentId, id)));
  return true;
}

export type QueuedCityPost = OwnCityPost & {
  /** For an answer: the question's text, or null when the question is gone. */
  question: string | null;
  /** For an answer: whether its question is published (an answer only shows under a published question). */
  questionLive: boolean;
};

/**
 * For the admin queue: posts with the given status, newest first, for one
 * city or all of them, with the question an answer replies to. `city`
 * lets an admin reach older posts than the newest hundred overall.
 */
export async function listCityPostsByStatus(db: Database, status: CityPostStatus, city?: string): Promise<QueuedCityPost[]> {
  const rows = await db.select(fullColumns).from(cityPosts)
    .where(city ? and(eq(cityPosts.status, status), eq(cityPosts.city, city)) : eq(cityPosts.status, status))
    .orderBy(desc(cityPosts.createdAt)).limit(100);
  const parentIds = [...new Set(rows.map((r) => r.parentId).filter((p): p is string => !!p))];
  // D1 takes at most 100 bound parameters per statement.
  const parents: Array<{ id: string; body: string; status: string; kind: string }> = [];
  for (let i = 0; i < parentIds.length; i += 50) {
    parents.push(...await db.select({ id: cityPosts.id, body: cityPosts.body, status: cityPosts.status, kind: cityPosts.kind })
      .from(cityPosts).where(inArray(cityPosts.id, parentIds.slice(i, i + 50))));
  }
  const questionOf = new Map(parents.map((p) => [p.id, p]));
  return rows.map((r) => {
    const q = r.parentId ? questionOf.get(r.parentId) : undefined;
    return { ...shape(r), status: r.status as CityPostStatus, question: q?.body ?? null, questionLive: q?.kind === 'question' && q.status === 'approved' };
  });
}

/**
 * Set the outcome of a review. Returns what the notification needs, null if
 * not found, or 'no-question' when an answer is being published whose
 * question is not on the page (it would be published and yet not shown).
 */
export async function reviewCityPost(
  db: Database,
  id: string,
  adminId: string,
  status: 'approved' | 'rejected',
): Promise<{ userId: string; city: string; kind: CityPostKind; title: string; body: string; was: CityPostStatus } | null | 'no-question'> {
  const before = await db.select({ status: cityPosts.status, kind: cityPosts.kind, parentId: cityPosts.parentId, city: cityPosts.city })
    .from(cityPosts).where(eq(cityPosts.id, id)).limit(1);
  if (!before[0]) return null;
  if (status === 'approved' && before[0].kind === 'answer' && !(before[0].parentId && await isApprovedQuestion(db, before[0].city, before[0].parentId))) return 'no-question';
  const rows = await db.update(cityPosts).set({ status, reviewedAt: now(), reviewedBy: adminId }).where(eq(cityPosts.id, id))
    .returning({ userId: cityPosts.userId, city: cityPosts.city, kind: cityPosts.kind, title: cityPosts.title, body: cityPosts.body });
  return rows[0] ? { ...rows[0], kind: rows[0].kind as CityPostKind, was: before[0].status as CityPostStatus } : null;
}
