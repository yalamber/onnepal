import { requireAdmin } from '@/lib/helpers/admin-auth';
import { json, readBody, tooLarge } from '@/lib/helpers/routes-api';
import { createNotification } from '@/lib/db/queries/notifications';
import { changeOfficeAndStatus, officeChangesMissing, reviewChange } from '@/lib/db/queries/office-changes';
import { officeBySlug } from '@/lib/offices';

/**
 * Record, decline or take down a suggested change: `{ status: 'approved' | 'rejected' }`. The member is told the
 * first time it is reviewed; a later change of mind (a take-down, or recording one declined before) is not sent to them.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;
    const { id } = await params;
    const body = await readBody(request);
    if (body === 'too-large') return tooLarge();
    if (!body || (body.status !== 'approved' && body.status !== 'rejected')) return json({ error: 'Send status: approved or rejected.' }, 400);
    const before = await changeOfficeAndStatus(auth.db, id);
    if (!before) return json({ error: 'Not found' }, 404);
    const o = officeBySlug(before.office);
    if (body.status === 'approved' && !o) return json({ error: 'That office is no longer on the site, so the change cannot be recorded.' }, 409);
    const row = await reviewChange(auth.db, id, auth.session.userId, body.status);
    if (!row) return json({ error: 'Not found' }, 404);
    if (before.status === 'pending') {
      const what = o ? o.title : 'an office';
      await createNotification(auth.db, body.status === 'approved'
        ? { userId: row.userId, type: 'change_approved', title: 'Your change is recorded', body: `The change you suggested to ${what} is now on its page.`, linkHref: o?.href ?? '/offices' }
        : { userId: row.userId, type: 'change_rejected', title: 'Your change is not recorded', body: `The change you suggested to ${what} is not shown. Check that the source says it, and send it again if it does.`, linkHref: o?.href ?? '/offices' },
      ).catch((e) => console.error('[api/admin/office-changes] notify failed', e));
    }
    return json({ ok: true });
  } catch (error) {
    if (officeChangesMissing(error)) return json({ error: 'Not found' }, 404);
    console.error('[api/admin/office-changes] PATCH failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
