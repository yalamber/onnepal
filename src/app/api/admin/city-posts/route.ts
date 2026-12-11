import { requireAdmin } from '@/lib/helpers/admin-auth';
import { json } from '@/lib/helpers/routes-api';
import { cityPostsMissing, listCityPostsByStatus } from '@/lib/db/queries/city-posts';
import type { CityPostStatus } from '@/lib/city-posts';

const STATUSES: CityPostStatus[] = ['pending', 'approved', 'rejected'];

/** The review queue: posts for city pages by status (pending by default). */
export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;
    const wanted = new URL(request.url).searchParams.get('status') as CityPostStatus | null;
    const status = wanted && STATUSES.includes(wanted) ? wanted : 'pending';
    return json({ status, posts: await listCityPostsByStatus(auth.db, status) });
  } catch (error) {
    if (cityPostsMissing(error)) return json({ status: 'pending', posts: [] });
    console.error('[api/admin/city-posts] GET failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
