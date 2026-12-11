import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json } from '@/lib/helpers/routes-api';
import { cityPostsMissing, listOwnCityPosts } from '@/lib/db/queries/city-posts';

/** The member's own posts and where each stands. */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    return json({ posts: await listOwnCityPosts(getDb(getD1Database()), session.userId) });
  } catch (error) {
    if (cityPostsMissing(error)) return json({ posts: [] });
    console.error('[api/city-posts/mine] GET failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
