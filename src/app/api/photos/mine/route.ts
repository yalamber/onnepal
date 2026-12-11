import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json } from '@/lib/helpers/routes-api';
import { listOwnPhotos, memberPhotosMissing } from '@/lib/db/queries/member-photos';

/** The member's own photos and where each stands. */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    return json({ photos: await listOwnPhotos(getDb(getD1Database()), session.userId) });
  } catch (error) {
    if (memberPhotosMissing(error)) return json({ photos: [] });
    console.error('[api/photos/mine] GET failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
