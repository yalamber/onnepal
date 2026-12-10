import { and, count, desc, eq } from 'drizzle-orm';
import { savedRoutes } from '../schema';
import type { Database } from '../index';
import type { SavedRouteSummary } from '@/lib/map/saved-routes';

const summary = {
  id: savedRoutes.id,
  name: savedRoutes.name,
  lengthM: savedRoutes.lengthM,
  pointCount: savedRoutes.pointCount,
  updatedAt: savedRoutes.updatedAt,
};

const now = () => Math.floor(Date.now() / 1000);

/**
 * True when the error says `saved_routes` does not exist yet (the code is
 * deployed before the migration is applied). Drizzle wraps the D1 error, so
 * the cause chain is checked too.
 */
export function isMissingTable(err: unknown): boolean {
  for (let e: unknown = err, depth = 0; e instanceof Error && depth < 5; e = e.cause, depth++) {
    if (/no such table: saved_routes\b/.test(e.message)) return true;
  }
  return false;
}

export async function listRoutes(db: Database, userId: string): Promise<SavedRouteSummary[]> {
  return db.select(summary).from(savedRoutes).where(eq(savedRoutes.userId, userId)).orderBy(desc(savedRoutes.updatedAt));
}

export async function countRoutes(db: Database, userId: string): Promise<number> {
  const rows = await db.select({ c: count() }).from(savedRoutes).where(eq(savedRoutes.userId, userId));
  return Number(rows[0]?.c ?? 0);
}

/** One of the member's own routes, with its geometry; null when it is not theirs. */
export async function getRoute(db: Database, userId: string, id: string): Promise<(SavedRouteSummary & { geometry: string }) | null> {
  const rows = await db
    .select({ ...summary, geometry: savedRoutes.geometry })
    .from(savedRoutes)
    .where(and(eq(savedRoutes.id, id), eq(savedRoutes.userId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function createRoute(
  db: Database,
  userId: string,
  input: { name: string; geometry: string; pointCount: number; lengthM: number },
): Promise<string> {
  const id = crypto.randomUUID();
  const t = now();
  await db.insert(savedRoutes).values({ id, userId, ...input, createdAt: t, updatedAt: t });
  return id;
}

/** Returns false when the route is not the member's (nothing changed). */
export async function updateRoute(
  db: Database,
  userId: string,
  id: string,
  patch: { name?: string; geometry?: string; pointCount?: number; lengthM?: number },
): Promise<boolean> {
  const rows = await db
    .update(savedRoutes)
    .set({ ...patch, updatedAt: now() })
    .where(and(eq(savedRoutes.id, id), eq(savedRoutes.userId, userId)))
    .returning({ id: savedRoutes.id });
  return rows.length > 0;
}

/** Returns false when the route is not the member's (nothing deleted). */
export async function deleteRoute(db: Database, userId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(savedRoutes)
    .where(and(eq(savedRoutes.id, id), eq(savedRoutes.userId, userId)))
    .returning({ id: savedRoutes.id });
  return rows.length > 0;
}
