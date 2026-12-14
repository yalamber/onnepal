import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json } from '@/lib/helpers/routes-api';
import { deleteOwnPendingChange, officeChangesMissing } from '@/lib/db/queries/office-changes';

/** Withdraw one of your own suggestions while it waits for review. Once recorded it is part of the office's record. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const { id } = await params;
    return (await deleteOwnPendingChange(getDb(getD1Database()), session.userId, id)) ? json({ ok: true }) : json({ error: 'Not found, or already reviewed' }, 404);
  } catch (error) {
    if (officeChangesMissing(error)) return json({ error: 'Not found' }, 404);
    console.error('[api/offices/changes] DELETE failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
