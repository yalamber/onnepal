import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json } from '@/lib/helpers/routes-api';
import { cityPostsMissing, deleteOwnCityPost } from '@/lib/db/queries/city-posts';

/** Withdraw one of your own posts, whatever its status. A published one leaves the page at once. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const { id } = await params;
    return (await deleteOwnCityPost(getDb(getD1Database()), session.userId, id)) ? json({ ok: true }) : json({ error: 'Not found' }, 404);
  } catch (error) {
    if (cityPostsMissing(error)) return json({ error: 'Not found' }, 404);
    console.error('[api/city-posts] DELETE failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
