import { requireAdmin } from '@/lib/helpers/admin-auth';
import { json, readBody, tooLarge } from '@/lib/helpers/routes-api';
import { dismissFlag, runOfficeCheck } from '@/lib/offices/check';
import { CHECK_NOTE, PARLIAMENT } from '@/lib/offices/parliament';

/** The daily check's flags, run now: Parliament's list against the recorded holders, and recent headlines. */
export async function GET() {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;
    const result = await runOfficeCheck(auth.db, Date.now());
    if (!result) return json({ error: 'The ward chairs could not be read just now. Try again in a moment.' }, 503);
    return json({ ...result, note: CHECK_NOTE, parliamentAsOf: PARLIAMENT.asOf });
  } catch (error) {
    console.error('[api/admin/office-check] GET failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}

/** Dismiss a flag: `{ key }`. */
export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) return auth.error;
    const body = await readBody(request);
    if (body === 'too-large') return tooLarge();
    const key = body && typeof body.key === 'string' ? body.key.slice(0, 600) : '';
    if (!key) return json({ error: 'Send the flag’s key.' }, 400);
    await dismissFlag(auth.db, key);
    return json({ ok: true });
  } catch (error) {
    console.error('[api/admin/office-check] POST failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
