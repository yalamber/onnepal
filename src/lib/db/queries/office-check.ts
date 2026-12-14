import { eq, sql } from 'drizzle-orm';
import { dataSnapshots } from '../schema';
import type { Database } from '../index';

/** What the daily check last found ("seen", to tell new flags from old) and the flags an admin dismissed. */
export interface CheckState { day: string; seen: string[]; dismissed: string[] }

const KEY = 'office-check';

export async function readCheckState(db: Database): Promise<CheckState> {
  const rows = await db.select({ payload: dataSnapshots.payload }).from(dataSnapshots).where(eq(dataSnapshots.key, KEY)).limit(1);
  try {
    const p = rows[0] ? (JSON.parse(rows[0].payload) as Partial<CheckState>) : {};
    return { day: p.day ?? '', seen: p.seen ?? [], dismissed: p.dismissed ?? [] };
  } catch {
    return { day: '', seen: [], dismissed: [] };
  }
}

export async function writeCheckState(db: Database, state: CheckState): Promise<void> {
  await db.insert(dataSnapshots).values({ key: KEY, payload: JSON.stringify(state), fetchedAt: new Date() })
    .onConflictDoUpdate({ target: dataSnapshots.key, set: { payload: sql`excluded.payload`, fetchedAt: sql`excluded.fetched_at` } });
}
