import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json } from '@/lib/helpers/routes-api';
import { candidateNewsMissing, deleteOwnNews } from '@/lib/db/queries/candidate-news';

/** Withdraw one of your own links, whatever its status. A published one leaves the page at once. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const { id } = await params;
    return (await deleteOwnNews(getDb(getD1Database()), session.userId, id)) ? json({ ok: true }) : json({ error: 'Not found' }, 404);
  } catch (error) {
    if (candidateNewsMissing(error)) return json({ error: 'Not found' }, 404);
    console.error('[api/candidate-news] DELETE failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
