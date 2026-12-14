import { requireAdmin } from '@/lib/helpers/admin-auth';
import { json, readBody, tooLarge } from '@/lib/helpers/routes-api';
import { createNotification } from '@/lib/db/queries/notifications';
import { candidateNewsMissing, listNewsSubject, reviewNews } from '@/lib/db/queries/candidate-news';
import { newsSubject } from '@/lib/elections/subjects';

/** Publish, decline or take down a news link: `{ status: 'approved' | 'rejected' }`. The member is told. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;
    const { id } = await params;
    const body = await readBody(request);
    if (body === 'too-large') return tooLarge();
    if (!body || (body.status !== 'approved' && body.status !== 'rejected')) return json({ error: 'Send status: approved or rejected.' }, 400);
    if (body.status === 'approved') {
      const pending = await listNewsSubject(auth.db, id);
      const about = pending ? await newsSubject(pending).catch(() => 'unreadable' as const) : null;
      if (about === 'unreadable') return json({ error: 'The page this link was sent for could not be checked just now. Try again in a moment.' }, 503);
      if (pending && !about) return json({ error: 'The page this link was sent for no longer exists, so it cannot be published.' }, 409);
    }
    const row = await reviewNews(auth.db, id, auth.session.userId, body.status);
    if (!row) return json({ error: 'Not found' }, 404);
    const about = await newsSubject(row.subject).catch(() => null);
    const where = about ? `${about.name}’s page` : 'the candidate’s page';
    await createNotification(auth.db, body.status === 'approved'
      ? { userId: row.userId, type: 'news_approved', title: 'Your news link is published', body: `“${row.title}” is now on ${where}.`, linkHref: about?.href ?? '/elections' }
      : { userId: row.userId, type: 'news_rejected', title: 'Your news link is not on the page', body: `“${row.title}” is not shown on ${where}.`, linkHref: about?.href ?? '/elections' },
    ).catch((e) => console.error('[api/admin/candidate-news] notify failed', e));
    return json({ ok: true });
  } catch (error) {
    if (candidateNewsMissing(error)) return json({ error: 'Not found' }, 404);
    console.error('[api/admin/candidate-news] PATCH failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
