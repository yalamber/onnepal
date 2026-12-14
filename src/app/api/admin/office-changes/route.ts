import { requireAdmin } from '@/lib/helpers/admin-auth';
import { json } from '@/lib/helpers/routes-api';
import { listApprovedChanges, listChangesByStatus, officeChangesMissing } from '@/lib/db/queries/office-changes';
import type { ChangeStatus } from '@/lib/offices/changes';
import { currentTerm, officeBySlug, officeTimeline } from '@/lib/offices';

const STATUSES: ChangeStatus[] = ['pending', 'approved', 'rejected'];

/**
 * The review queue for changes to office holders, by status (pending by default). Each comes with its office, who
 * holds it as recorded, and, for recorded ones, whether it fits the record (`unplaced`: a departure of someone who
 * does not hold the office, or a repeat).
 */
export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;
    const wanted = new URL(request.url).searchParams.get('status') as ChangeStatus | null;
    const status = wanted && STATUSES.includes(wanted) ? wanted : 'pending';
    const rows = await listChangesByStatus(auth.db, status);
    const unplaced = new Set<string>();
    const offices = new Map<string, { title: string; href: string; holder: string | null } | null>();
    await Promise.all([...new Set(rows.map((r) => r.office))].map(async (slug) => {
      const o = officeBySlug(slug);
      if (!o) { offices.set(slug, null); return; }
      const t = await currentTerm(o);
      const line = officeTimeline(t === 'gone' ? null : t, await listApprovedChanges(auth.db, slug));
      for (const c of line.unplaced) unplaced.add(c.id);
      offices.set(slug, { title: o.title, href: o.href, holder: t === 'gone' ? '(could not be read)' : line.current?.name ?? null });
    }));
    return json({ status, changes: rows.map((r) => ({ ...r, about: offices.get(r.office) ?? null, unplaced: unplaced.has(r.id) })) });
  } catch (error) {
    if (officeChangesMissing(error)) return json({ status: 'pending', changes: [] });
    console.error('[api/admin/office-changes] GET failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
