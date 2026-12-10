import { getDb, type Database } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { isMissingTable } from '@/lib/db/queries/saved-routes';
import { MAX_BODY_BYTES, tooLargeBody } from '@/lib/map/saved-routes';

/** JSON that is never cached: saved routes are private to the member. */
export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
  });
}

/** Answer for a body larger than the API reads. */
export const tooLarge = () => json({ error: 'That is too large to save.' }, 413);

/**
 * The request body as an object; null when it is not JSON; 'too-large' when
 * it is bigger than a full route could be (checked before parsing).
 */
export async function readBody(request: Request): Promise<Record<string, unknown> | null | 'too-large'> {
  if (tooLargeBody(request.headers.get('content-length'))) return 'too-large';
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return 'too-large';
    const body: unknown = JSON.parse(text);
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Run a saved-routes handler for the signed-in member. Answers 401 when
 * signed out. If the table has not been created yet, `whenNoTable` decides
 * the answer (an empty list for reads); otherwise 503.
 */
export async function forMember(
  run: (ctx: { db: Database; userId: string }) => Promise<Response>,
  whenNoTable?: () => Response,
): Promise<Response> {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    return await run({ db: getDb(getD1Database()), userId: session.userId });
  } catch (error) {
    if (isMissingTable(error)) {
      return whenNoTable ? whenNoTable() : json({ error: 'Saved routes are not available yet. Try again shortly.' }, 503);
    }
    console.error('Saved routes API error:', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
