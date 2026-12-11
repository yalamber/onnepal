import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json, readBody, tooLarge } from '@/lib/helpers/routes-api';
import { notifyAllAdmins } from '@/lib/db/queries/notifications';
import { getUserById } from '@/lib/db/queries/users';
import { cityPostsMissing, countPendingCityPosts, createCityPost, isApprovedQuestion, listApprovedCityPosts } from '@/lib/db/queries/city-posts';
import { KIND_LABEL, MAX_PENDING_CITY_POSTS, canPostToCity, cleanCityPost, kathmanduToday, postHeadline } from '@/lib/city-posts';
import { cleanCreditName } from '@/lib/treks/shared';
import { diasporaCityBySlug } from '@/lib/nepal-cities';

/**
 * What is published on a city's page: `?city=<slug>`. Read fresh every
 * time (never cached), so a post that is withdrawn or taken down is gone
 * at once.
 */
export async function GET(request: Request) {
  const city = new URL(request.url).searchParams.get('city') ?? '';
  if (!canPostToCity(city)) return json({ posts: [] });
  return json({ posts: await listApprovedCityPosts(getDb(getD1Database()), city), today: kathmanduToday() });
}

/**
 * Post to a city's page: `{ city, kind, agreed: true, … }` (fields per kind
 * in `cleanCityPost`). It waits for an admin; nothing is public until
 * approved.
 */
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Sign in again to post.' }, 401);
    const body = await readBody(request);
    if (body === 'too-large') return tooLarge();
    if (!body) return json({ error: 'Send the post as JSON.' }, 400);

    const city = typeof body.city === 'string' ? body.city : '';
    if (!canPostToCity(city)) return json({ error: 'That city page does not take posts.' }, 400);
    // The statement on the form is recorded here, not just shown there.
    if (body.agreed !== true) return json({ error: 'Confirm that this can be shown publicly under your display name.' }, 400);
    const clean = cleanCityPost(body, kathmanduToday());
    if (!clean.ok) return json({ error: clean.error }, 400);

    const db = getDb(getD1Database());
    if (clean.value.kind === 'answer' && !(await isApprovedQuestion(db, city, clean.value.parentId!))) {
      return json({ error: 'That question is no longer on the page.' }, 400);
    }
    if ((await countPendingCityPosts(db, session.userId)) >= MAX_PENDING_CITY_POSTS) {
      return json({ error: `You have ${MAX_PENDING_CITY_POSTS} posts waiting for review. Wait for those before sending more.` }, 409);
    }
    const member = await getUserById(db, session.userId);
    if (!member) return json({ error: 'Unauthorized' }, 401);
    const created = await createCityPost(db, session.userId, city, cleanCreditName(member.displayName), clean.value);
    await notifyAllAdmins(db, {
      type: 'city_post_pending',
      title: `New ${KIND_LABEL[clean.value.kind].toLowerCase()} for ${diasporaCityBySlug(city)?.name ?? city} to review`,
      body: postHeadline(clean.value),
      linkHref: '/admin/city-posts',
    }).catch((e) => console.error('[api/city-posts] notify failed', e));
    return json(created, 201);
  } catch (error) {
    if (cityPostsMissing(error)) return json({ error: 'Posting is not available yet. Try again shortly.' }, 503);
    console.error('[api/city-posts] POST failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
