import { sql } from 'drizzle-orm';
import type { Database } from '../index';

/**
 * Take one from a budget of calls to an outside service: `key` names the
 * service and the window ("forecast:2026-12-12T02"), `limit` is how many
 * the window allows, `ttlSeconds` how long the row is kept. True when the
 * call may go ahead. Counted in the database, so the cap holds across
 * every data centre. If the table is not there (code deployed before its
 * migration) the call is allowed and the error logged.
 */
export async function spendBudget(db: Database, key: string, limit: number, ttlSeconds: number): Promise<boolean> {
  const now = Math.floor(Date.now() / 1000);
  try {
    const rows = await db.all<{ n: number }>(sql`
      INSERT INTO api_counters (key, n, expires_at) VALUES (${key}, 1, ${now + ttlSeconds})
      ON CONFLICT(key) DO UPDATE SET n = n + 1
      RETURNING n`);
    const n = Number(rows[0]?.n ?? 1);
    // Now and then, clear out windows that have passed.
    if (n === 1) await db.run(sql`DELETE FROM api_counters WHERE expires_at < ${now}`).catch(() => {});
    return n <= limit;
  } catch (err) {
    console.error('[api budget] could not count', err);
    return true;
  }
}
