import { requireAdmin } from '@/lib/helpers/admin-auth';
import { json, readBody, tooLarge } from '@/lib/helpers/routes-api';
import { createNotification } from '@/lib/db/queries/notifications';
import { memberPhotosMissing, photoForNotice, photoStorage, setFeatured, setPhotoReview } from '@/lib/db/queries/member-photos';
import { canFeature } from '@/lib/member-photos';
import { placeHref, placeLabel } from '@/lib/member-photo-places';
import { deleteCopies, publish } from '@/lib/helpers/member-photo-storage';

/**
 * Review a member photo: `{ status: 'approved' | 'rejected' }` publishes it
 * (copies it to a public address) or declines or takes it down (deletes
 * the public copy, keeps the private one); `{ featured: true | false }`
 * makes a published, tagged, landscape photo head its place's page.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;
    const { id } = await params;
    const body = await readBody(request);
    if (body === 'too-large') return tooLarge();
    if (!body) return json({ error: 'Send JSON.' }, 400);
    const photo = await photoStorage(auth.db, id);
    if (!photo) return json({ error: 'Not found' }, 404);

    if (typeof body.featured === 'boolean') {
      if (body.featured) {
        if (photo.status !== 'approved' || !photo.publicKey) return json({ error: 'Publish the photo first.' }, 409);
        if (!photo.place) return json({ error: 'The photo is not tagged to a trek or city.' }, 409);
        if (!canFeature(photo.width, photo.height)) return json({ error: 'Only a landscape photo can head a page.' }, 409);
      }
      await setFeatured(auth.db, id, photo.place ?? '', body.featured);
      return json({ ok: true });
    }

    if (body.status !== 'approved' && body.status !== 'rejected') return json({ error: 'Send status: approved or rejected.' }, 400);
    if (body.status === photo.status) return json({ ok: true }); // nothing changed: no second notification

    if (body.status === 'approved') {
      const base = await publish(id, photo.privateKey);
      try {
        await setPhotoReview(auth.db, id, auth.session.userId, 'approved', base);
      } catch (e) {
        await deleteCopies(base).catch(() => {}); // not recorded: do not leave it at a public address
        throw e;
      }
    } else {
      // The public copy goes first: if that fails, the photo stays published and listed, so it can be taken down again.
      try {
        await deleteCopies(photo.publicKey);
      } catch (e) {
        console.error('[api/admin/photos] delete public copy failed', id, e);
        return json({ error: 'The public copy could not be deleted just now. Try again.' }, 503);
      }
      await setPhotoReview(auth.db, id, auth.session.userId, 'rejected', null);
    }

    const notice = await photoForNotice(auth.db, id);
    if (notice) {
      const where = placeLabel(notice.place);
      const quoted = `"${notice.caption}"`;
      await createNotification(auth.db, body.status === 'approved'
        ? { userId: notice.userId, type: 'photo_approved', title: 'Your photo is published', body: `${quoted} is now on OnNepal${where ? `, on the ${where} page` : ''}.`, linkHref: placeHref(notice.place) ?? '/photos' }
        : photo.status === 'approved'
          ? { userId: notice.userId, type: 'photo_rejected', title: 'Your photo was taken down', body: `${quoted} is no longer on OnNepal.`, linkHref: '/photos/submit' }
          : { userId: notice.userId, type: 'photo_rejected', title: 'Your photo was not published', body: `${quoted} wasn’t approved.`, linkHref: '/photos/submit' },
      ).catch((e) => console.error('[api/admin/photos] notify failed', e));
    }
    return json({ ok: true });
  } catch (error) {
    if (memberPhotosMissing(error)) return json({ error: 'Not found' }, 404);
    console.error('[api/admin/photos] PATCH failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
