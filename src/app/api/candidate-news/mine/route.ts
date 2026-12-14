import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json } from '@/lib/helpers/routes-api';
import { candidateNewsMissing, listOwnNews } from '@/lib/db/queries/candidate-news';

/** The signed-in member's own news links, with their status. */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    return json({ news: await listOwnNews(getDb(getD1Database()), session.userId) });
  } catch (error) {
    if (candidateNewsMissing(error)) return json({ news: [] });
    console.error('[api/candidate-news/mine] GET failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
