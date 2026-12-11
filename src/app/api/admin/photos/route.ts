import { requireAdmin } from '@/lib/helpers/admin-auth';
import { json } from '@/lib/helpers/routes-api';
import { listPhotosByStatus, memberPhotosMissing } from '@/lib/db/queries/member-photos';
import type { MemberPhotoStatus } from '@/lib/member-photos';

const STATUSES: MemberPhotoStatus[] = ['pending', 'approved', 'rejected'];

/** The review queue: member photos by status (pending by default). */
export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;
    const wanted = new URL(request.url).searchParams.get('status') as MemberPhotoStatus | null;
    const status = wanted && STATUSES.includes(wanted) ? wanted : 'pending';
    return json({ status, photos: await listPhotosByStatus(auth.db, status) });
  } catch (error) {
    if (memberPhotosMissing(error)) return json({ status: 'pending', photos: [] });
    console.error('[api/admin/photos] GET failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
