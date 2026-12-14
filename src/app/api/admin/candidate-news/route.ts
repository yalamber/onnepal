import { requireAdmin } from '@/lib/helpers/admin-auth';
import { json } from '@/lib/helpers/routes-api';
import { candidateNewsMissing, listNewsByStatus } from '@/lib/db/queries/candidate-news';
import type { NewsStatus } from '@/lib/candidate-news';
import { newsSubject } from '@/lib/elections/subjects';

const STATUSES: NewsStatus[] = ['pending', 'approved', 'rejected'];

/** The review queue for candidate news links, by status (pending by default), each with the page it is for. */
export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;
    const wanted = new URL(request.url).searchParams.get('status') as NewsStatus | null;
    const status = wanted && STATUSES.includes(wanted) ? wanted : 'pending';
    const rows = await listNewsByStatus(auth.db, status);
    return json({ status, news: rows.map((r) => ({ ...r, about: newsSubject(r.subject) })) });
  } catch (error) {
    if (candidateNewsMissing(error)) return json({ status: 'pending', news: [] });
    console.error('[api/admin/candidate-news] GET failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
