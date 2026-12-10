import { requireAdmin } from '@/lib/helpers/admin-auth';
import { json, readBody, tooLarge } from '@/lib/helpers/routes-api';
import { createNotification } from '@/lib/db/queries/notifications';
import { reviewSuggestion, sharedTreksMissing } from '@/lib/db/queries/shared-treks';
import { cleanTrekStats } from '@/lib/treks/shared';

/**
 * Approve or reject a shared trek: `{ status: 'approved' | 'rejected', stats? }`.
 * `stats` (heights and profile) is worked out in the admin's browser from
 * the terrain tiles and checked here before it is stored.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;
    const { id } = await params;
    const body = await readBody(request);
    if (body === 'too-large') return tooLarge();
    if (!body || (body.status !== 'approved' && body.status !== 'rejected')) return json({ error: 'Send status: approved or rejected.' }, 400);

    const stats = body.status === 'approved' ? cleanTrekStats(body.stats) : null;
    const row = await reviewSuggestion(auth.db, id, auth.session.userId, body.status, stats);
    if (!row) return json({ error: 'Not found' }, 404);
    if (row.was === body.status) return json({ ok: true, slug: row.slug }); // nothing changed: no second notification

    await createNotification(auth.db, body.status === 'approved'
      ? { userId: row.userId, type: 'trek_approved', title: 'Your trek is published', body: `"${row.name}" is now on OnNepal.`, linkHref: `/treks/shared/${row.slug}` }
      : row.was === 'approved'
        ? { userId: row.userId, type: 'trek_rejected', title: 'Your trek was taken down', body: `"${row.name}" is no longer on OnNepal. You can send a corrected recording.`, linkHref: '/treks/suggest' }
        : { userId: row.userId, type: 'trek_rejected', title: 'Your trek was not published', body: `"${row.name}" wasn’t approved. You can send a corrected recording.`, linkHref: '/treks/suggest' },
    ).catch((e) => console.error('[api/admin/treks] notify failed', e));
    return json({ ok: true, slug: row.slug });
  } catch (error) {
    if (sharedTreksMissing(error)) return json({ error: 'Not found' }, 404);
    console.error('[api/admin/treks] PATCH failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
