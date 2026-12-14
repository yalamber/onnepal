import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json } from '@/lib/helpers/routes-api';
import { listOwnChanges, officeChangesMissing } from '@/lib/db/queries/office-changes';

/** The signed-in member's own suggestions, with their status: `?office=<slug>` for one office's. */
export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const office = new URL(request.url).searchParams.get('office');
    const rows = await listOwnChanges(getDb(getD1Database()), session.userId);
    return json({ changes: office ? rows.filter((r) => r.office === office) : rows });
  } catch (error) {
    if (officeChangesMissing(error)) return json({ changes: [] });
    console.error('[api/offices/changes/mine] GET failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
