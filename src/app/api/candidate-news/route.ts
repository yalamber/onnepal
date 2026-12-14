import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json, readBody, tooLarge } from '@/lib/helpers/routes-api';
import { notifyAllAdmins } from '@/lib/db/queries/notifications';
import { getUserById } from '@/lib/db/queries/users';
import { candidateNewsMissing, countPendingNews, createNews, listApprovedNews, newsAlreadySent } from '@/lib/db/queries/candidate-news';
import { MAX_NEWS_PER_DAY, MAX_PENDING_NEWS, NEWS_NOTE, cleanNews } from '@/lib/candidate-news';
import { spendBudget } from '@/lib/db/queries/api-budget';
import { newsSubject } from '@/lib/elections/subjects';
import { cleanCreditName } from '@/lib/treks/shared';

/** What is published for a candidate: `?subject=candidate:<slug>`. Never cached, so a take-down is gone at once. */
export async function GET(request: Request) {
  const subject = new URL(request.url).searchParams.get('subject') ?? '';
  const about = await newsSubject(subject).catch(() => 'unknown' as const);
  if (!about) return json({ news: [], note: NEWS_NOTE });
  return json({ news: await listApprovedNews(getDb(getD1Database()), subject), note: NEWS_NOTE });
}

/** Send a link: `{ subject, url, title, description, agreed: true }`. It waits for an admin. */
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Sign in again to send this.' }, 401);
    const body = await readBody(request);
    if (body === 'too-large') return tooLarge();
    if (!body) return json({ error: 'Send it as JSON.' }, 400);

    const subject = typeof body.subject === 'string' ? body.subject : '';
    const about = await newsSubject(subject).catch(() => 'unreadable' as const);
    if (about === 'unreadable') return json({ error: 'This could not be checked just now. Try again in a moment.' }, 503);
    if (!about) return json({ error: 'That page does not take news links.' }, 400);
    if (body.agreed !== true) return json({ error: 'Confirm that this can be shown publicly under your display name.' }, 400);
    const clean = cleanNews(body);
    if (!clean.ok) return json({ error: clean.error }, 400);

    const db = getDb(getD1Database());
    if (await newsAlreadySent(db, subject, clean.value.url)) return json({ error: 'That link is already on the page, or waiting to be.' }, 409);
    if ((await countPendingNews(db, session.userId)) >= MAX_PENDING_NEWS) {
      return json({ error: `You have ${MAX_PENDING_NEWS} links waiting for review. Wait for those before sending more.` }, 409);
    }
    // Counted across sends, so withdrawing and sending again does not get round it.
    if (!(await spendBudget(db, `news-send:${session.userId}:${new Date().toISOString().slice(0, 10)}`, MAX_NEWS_PER_DAY, 2 * 86_400))) {
      return json({ error: `You have sent ${MAX_NEWS_PER_DAY} links today. Try again tomorrow.` }, 429);
    }
    const member = await getUserById(db, session.userId);
    if (!member) return json({ error: 'Unauthorized' }, 401);
    const created = await createNews(db, session.userId, subject, cleanCreditName(member.displayName), clean.value);
    await notifyAllAdmins(db, {
      type: 'news_pending',
      title: `News link about ${about.name} to review`,
      body: clean.value.title,
      linkHref: '/admin/candidate-news',
    }).catch((e) => console.error('[api/candidate-news] notify failed', e));
    return json(created, 201);
  } catch (error) {
    if (candidateNewsMissing(error)) return json({ error: 'Sending news is not available yet. Try again shortly.' }, 503);
    console.error('[api/candidate-news] POST failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
