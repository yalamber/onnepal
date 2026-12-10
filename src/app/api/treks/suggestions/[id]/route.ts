import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json } from '@/lib/helpers/routes-api';
import { deleteOwnSuggestion, sharedTreksMissing } from '@/lib/db/queries/shared-treks';

/** Withdraw one of your own treks, whatever its status. An approved trek's page goes with it. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const { id } = await params;
    return (await deleteOwnSuggestion(getDb(getD1Database()), session.userId, id)) ? json({ ok: true }) : json({ error: 'Not found' }, 404);
  } catch (error) {
    if (sharedTreksMissing(error)) return json({ error: 'Not found' }, 404);
    console.error('[api/treks/suggestions] DELETE failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
