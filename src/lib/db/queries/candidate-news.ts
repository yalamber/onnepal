import { and, count, desc, eq } from 'drizzle-orm';
import { candidateNews } from '../schema';
import type { Database } from '../index';
import type { CleanNews, NewsStatus } from '@/lib/candidate-news';

const now = () => Math.floor(Date.now() / 1000);

/** True when the table has not been created yet (code deployed before the migration). */
export function candidateNewsMissing(err: unknown): boolean {
  for (let e: unknown = err, depth = 0; e instanceof Error && depth < 5; e = e.cause, depth++) {
    if (/no such table: candidate_news\b/.test(e.message)) return true;
  }
  return false;
}

/** What the public gets: no member id, only the name the link is credited to. */
const publicColumns = {
  id: candidateNews.id,
  url: candidateNews.url,
  title: candidateNews.title,
  description: candidateNews.description,
  site: candidateNews.site,
  by: candidateNews.creditName,
  createdAt: candidateNews.createdAt,
};
const fullColumns = { ...publicColumns, subject: candidateNews.subject, status: candidateNews.status };

export interface PublicNews { id: string; url: string; title: string; description: string; site: string; by: string; createdAt: number }
export type OwnNews = PublicNews & { subject: string; status: NewsStatus };

export async function countPendingNews(db: Database, userId: string): Promise<number> {
  const rows = await db.select({ c: count() }).from(candidateNews).where(and(eq(candidateNews.userId, userId), eq(candidateNews.status, 'pending')));
  return Number(rows[0]?.c ?? 0);
}

/** True when that link is already on that page, or waiting to be. */
export async function newsAlreadySent(db: Database, subject: string, url: string): Promise<boolean> {
  const rows = await db.select({ status: candidateNews.status }).from(candidateNews)
    .where(and(eq(candidateNews.subject, subject), eq(candidateNews.url, url))).limit(5);
  return rows.some((r) => r.status !== 'rejected');
}

export async function createNews(db: Database, userId: string, subject: string, creditName: string, news: CleanNews): Promise<{ id: string }> {
  const id = crypto.randomUUID();
  const t = now();
  await db.insert(candidateNews).values({ id, userId, subject, ...news, creditName, agreedAt: t, status: 'pending', createdAt: t });
  return { id };
}

/** Everything published for a subject, newest first. Empty if the table is not there yet. */
export async function listApprovedNews(db: Database, subject: string): Promise<PublicNews[]> {
  try {
    const rows = await db.select(publicColumns).from(candidateNews)
      .where(and(eq(candidateNews.subject, subject), eq(candidateNews.status, 'approved'))).orderBy(desc(candidateNews.createdAt)).limit(100);
    return rows.map((r) => ({ ...r, by: r.by || 'a member' }));
  } catch (err) {
    if (!candidateNewsMissing(err)) console.error('[candidate news] list failed', err);
    return [];
  }
}

/** The member's own links, newest first. */
export async function listOwnNews(db: Database, userId: string): Promise<OwnNews[]> {
  const rows = await db.select(fullColumns).from(candidateNews).where(eq(candidateNews.userId, userId)).orderBy(desc(candidateNews.createdAt)).limit(100);
  return rows.map((r) => ({ ...r, status: r.status as NewsStatus }));
}

/** Withdraw one of your own, whatever its status. False when it is not the member's. */
export async function deleteOwnNews(db: Database, userId: string, id: string): Promise<boolean> {
  const own = await db.select({ id: candidateNews.id }).from(candidateNews).where(and(eq(candidateNews.id, id), eq(candidateNews.userId, userId))).limit(1);
  if (!own[0]) return false;
  await db.delete(candidateNews).where(eq(candidateNews.id, id));
  return true;
}

/** For the admin queue: links with the given status, newest first. */
export async function listNewsByStatus(db: Database, status: NewsStatus): Promise<OwnNews[]> {
  const rows = await db.select(fullColumns).from(candidateNews).where(eq(candidateNews.status, status)).orderBy(desc(candidateNews.createdAt)).limit(200);
  return rows.map((r) => ({ ...r, status: r.status as NewsStatus }));
}

/** Set the outcome of a review; what the notification needs, or null if not found. */
export async function reviewNews(db: Database, id: string, adminId: string, status: 'approved' | 'rejected'): Promise<{ userId: string; subject: string; title: string } | null> {
  const rows = await db.update(candidateNews).set({ status, reviewedAt: now(), reviewedBy: adminId }).where(eq(candidateNews.id, id))
    .returning({ userId: candidateNews.userId, subject: candidateNews.subject, title: candidateNews.title });
  return rows[0] ?? null;
}

/** The subject a link was sent for, or null when there is no such link. */
export async function listNewsSubject(db: Database, id: string): Promise<string | null> {
  const rows = await db.select({ subject: candidateNews.subject }).from(candidateNews).where(eq(candidateNews.id, id)).limit(1);
  return rows[0]?.subject ?? null;
}
