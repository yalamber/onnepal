import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { parseRouteGeometry } from '@/lib/map/saved-routes';
import { json, readBody, tooLarge } from '@/lib/helpers/routes-api';
import { notifyAllAdmins } from '@/lib/db/queries/notifications';
import { countPendingSuggestions, createSuggestion, listOwnSuggestions, sharedTreksMissing } from '@/lib/db/queries/shared-treks';
import { MAX_PENDING_SUGGESTIONS, MIN_SHARED_TREK_M, cleanCreditName, cleanTrekName, cleanTrekNote } from '@/lib/treks/shared';
import { getUserById } from '@/lib/db/queries/users';

const notReady = () => json({ error: 'Sharing treks is not available yet. Try again shortly.' }, 503);

/** The member's own suggestions and where each stands. */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    return json({ treks: await listOwnSuggestions(getDb(getD1Database()), session.userId) });
  } catch (error) {
    if (sharedTreksMissing(error)) return json({ treks: [] });
    console.error('[api/treks/suggestions] GET failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}

/** Suggest a trek: `{ name, note?, geometry, agreed: true }`. It waits for an admin; nothing is public until approved. */
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    const body = await readBody(request);
    if (body === 'too-large') return tooLarge();
    if (!body) return json({ error: 'Send the trek as JSON.' }, 400);

    // The licence statement on the form is recorded here, not just shown there.
    if (body.agreed !== true) return json({ error: 'Confirm that the recording is yours to share.' }, 400);
    const name = cleanTrekName(body.name);
    if (!name) return json({ error: 'Give the trek a name of 3 to 80 characters.' }, 400);
    const note = cleanTrekNote(body.note);
    if (note == null) return json({ error: 'Keep the note to one line of at most 240 characters.' }, 400);
    const geometry = parseRouteGeometry(body.geometry);
    if (!geometry.ok) return json({ error: geometry.error }, 400);
    if (geometry.lengthM < MIN_SHARED_TREK_M) return json({ error: 'That line is under a kilometre. Share a recording of the whole trek.' }, 400);

    const db = getDb(getD1Database());
    if ((await countPendingSuggestions(db, session.userId)) >= MAX_PENDING_SUGGESTIONS) {
      return json({ error: `You have ${MAX_PENDING_SUGGESTIONS} treks waiting for review. Wait for those before sending more.` }, 409);
    }
    const member = await getUserById(db, session.userId);
    if (!member) return json({ error: 'Unauthorized' }, 401);
    const created = await createSuggestion(db, session.userId, {
      name, note, creditName: cleanCreditName(member.displayName), geometry: body.geometry as string, pointCount: geometry.points.length, lengthM: geometry.lengthM,
    });
    await notifyAllAdmins(db, {
      type: 'trek_pending',
      title: 'New shared trek to review',
      body: name,
      linkHref: '/admin/treks',
    }).catch((e) => console.error('[api/treks/suggestions] notify failed', e));
    return json(created, 201);
  } catch (error) {
    if (sharedTreksMissing(error)) return notReady();
    console.error('[api/treks/suggestions] POST failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
