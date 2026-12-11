import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json } from '@/lib/helpers/routes-api';
import { deleteOwnPhoto, memberPhotosMissing, photoStorage } from '@/lib/db/queries/member-photos';
import { deleteCopies } from '@/lib/helpers/member-photo-storage';

/** Withdraw one of your own photos, whatever its status: the record and every copy are deleted. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const { id } = await params;
    const db = getDb(getD1Database());
    const photo = await photoStorage(db, id);
    if (!photo || photo.userId !== session.userId) return json({ error: 'Not found' }, 404);
    // The public copy goes first: if that fails, nothing changes and the member can try again,
    // rather than the photo staying at its public address with no record of it.
    try {
      await deleteCopies(photo.publicKey);
    } catch (e) {
      console.error('[api/photos] delete public copy failed', id, e);
      return json({ error: 'That could not be withdrawn just now. Try again in a moment.' }, 503);
    }
    const gone = await deleteOwnPhoto(db, session.userId, id);
    if (!gone) return json({ error: 'Not found' }, 404);
    await deleteCopies(gone.privateKey).catch((e) => console.error('[api/photos] delete private copy failed', id, e));
    return json({ ok: true });
  } catch (error) {
    if (memberPhotosMissing(error)) return json({ error: 'Not found' }, 404);
    console.error('[api/photos] DELETE failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
