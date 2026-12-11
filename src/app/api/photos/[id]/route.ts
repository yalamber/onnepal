import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json } from '@/lib/helpers/routes-api';
import { deleteOwnPhoto, memberPhotosMissing } from '@/lib/db/queries/member-photos';
import { deleteCopies } from '@/lib/helpers/member-photo-storage';

/** Withdraw one of your own photos, whatever its status: the record and every copy are deleted. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const { id } = await params;
    const gone = await deleteOwnPhoto(getDb(getD1Database()), session.userId, id);
    if (!gone) return json({ error: 'Not found' }, 404);
    await Promise.all([deleteCopies(gone.publicKey), deleteCopies(gone.privateKey)])
      .catch((e) => console.error('[api/photos] delete copies failed', id, e));
    return json({ ok: true });
  } catch (error) {
    if (memberPhotosMissing(error)) return json({ error: 'Not found' }, 404);
    console.error('[api/photos] DELETE failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
