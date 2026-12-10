import { requireAdmin } from '@/lib/helpers/admin-auth';
import { json } from '@/lib/helpers/routes-api';
import { listSuggestionsByStatus, sharedTreksMissing } from '@/lib/db/queries/shared-treks';
import type { SharedTrekStatus } from '@/lib/treks/shared';

const STATUSES: SharedTrekStatus[] = ['pending', 'approved', 'rejected'];

/** The review queue: shared treks by status (pending by default), with their lines. */
export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;
    const wanted = new URL(request.url).searchParams.get('status') as SharedTrekStatus | null;
    const status = wanted && STATUSES.includes(wanted) ? wanted : 'pending';
    return json({ status, treks: await listSuggestionsByStatus(auth.db, status) });
  } catch (error) {
    if (sharedTreksMissing(error)) return json({ status: 'pending', treks: [] });
    console.error('[api/admin/treks] GET failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
