import { requireAdmin } from '@/lib/helpers/admin-auth';
import { json, readBody, tooLarge } from '@/lib/helpers/routes-api';
import { createNotification } from '@/lib/db/queries/notifications';
import { cityPostsMissing, reviewCityPost } from '@/lib/db/queries/city-posts';
import { KIND_LABEL, postHeadline } from '@/lib/city-posts';
import { diasporaCityBySlug } from '@/lib/nepal-cities';

/** Publish or decline a post: `{ status: 'approved' | 'rejected' }`. The member is told. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;
    const { id } = await params;
    const body = await readBody(request);
    if (body === 'too-large') return tooLarge();
    if (!body || (body.status !== 'approved' && body.status !== 'rejected')) return json({ error: 'Send status: approved or rejected.' }, 400);

    const row = await reviewCityPost(auth.db, id, auth.session.userId, body.status);
    if (!row) return json({ error: 'Not found' }, 404);
    if (row === 'no-question') return json({ error: 'The question this answers is not published, so the answer would not show. Publish the question first, or decline the answer.' }, 409);
    if (row.was === body.status) return json({ ok: true }); // nothing changed: no second notification

    const what = `Your ${KIND_LABEL[row.kind].toLowerCase()}`;
    const where = diasporaCityBySlug(row.city)?.name ?? row.city;
    const quoted = `"${postHeadline(row)}"`;
    await createNotification(auth.db, body.status === 'approved'
      ? { userId: row.userId, type: 'city_post_approved', title: `${what} is published`, body: `${quoted} is now on the ${where} page.`, linkHref: `/city/${row.city}#board` }
      : row.was === 'approved'
        ? { userId: row.userId, type: 'city_post_rejected', title: `${what} was taken down`, body: `${quoted} is no longer on the ${where} page.`, linkHref: `/city/${row.city}/post` }
        : { userId: row.userId, type: 'city_post_rejected', title: `${what} was not published`, body: `${quoted} wasn’t approved for the ${where} page.`, linkHref: `/city/${row.city}/post` },
    ).catch((e) => console.error('[api/admin/city-posts] notify failed', e));
    return json({ ok: true });
  } catch (error) {
    if (cityPostsMissing(error)) return json({ error: 'Not found' }, 404);
    console.error('[api/admin/city-posts] PATCH failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
