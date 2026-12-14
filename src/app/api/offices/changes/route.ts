import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json, readBody, tooLarge } from '@/lib/helpers/routes-api';
import { notifyAllAdmins } from '@/lib/db/queries/notifications';
import { getUserById } from '@/lib/db/queries/users';
import { spendBudget } from '@/lib/db/queries/api-budget';
import { countPendingChanges, createChange, listApprovedChanges, officeChangesMissing } from '@/lib/db/queries/office-changes';
import { CHANGES_NOTE, MAX_CHANGES_PER_DAY, MAX_PENDING_CHANGES, cleanChange } from '@/lib/offices/changes';
import { currentTerm, earliestDay, officeBySlug, officeTimeline } from '@/lib/offices';
import { kathmanduToday } from '@/lib/calendar/bs';
import { cleanCreditName } from '@/lib/treks/shared';

/** Who has held an office, as recorded: `?office=<slug>`. Never cached, so a change taken down is gone at once. */
export async function GET(request: Request) {
  try {
    const o = officeBySlug(new URL(request.url).searchParams.get('office') ?? '');
    if (!o) return json({ error: 'No such office.' }, 404);
    const t = await currentTerm(o);
    if (t === 'gone') return json({ error: 'Try again in a moment.' }, 503);
    const line = officeTimeline(t, await listApprovedChanges(getDb(getD1Database()), o.slug));
    return json({ office: { title: o.title, url: `https://onnepal.com${o.href}` }, terms: line.terms, current: line.current, note: CHANGES_NOTE });
  } catch (error) {
    console.error('[api/offices/changes] GET failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}

/** Suggest a change: `{ office, kind, reason, personEn, personNe, party, date, sourceUrl, note, agreed: true }`. It waits for an admin. */
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Sign in again to send this.' }, 401);
    const body = await readBody(request);
    if (body === 'too-large') return tooLarge();
    if (!body) return json({ error: 'Send it as JSON.' }, 400);
    const o = officeBySlug(typeof body.office === 'string' ? body.office : '');
    if (!o) return json({ error: 'That office is not on the site.' }, 400);
    if (body.agreed !== true) return json({ error: 'Confirm that the source says this.' }, 400);
    const clean = cleanChange(body, { earliest: earliestDay(o), today: kathmanduToday(new Date()) });
    if (!clean.ok) return json({ error: clean.error }, 400);

    const db = getDb(getD1Database());
    if ((await countPendingChanges(db, session.userId)) >= MAX_PENDING_CHANGES) {
      return json({ error: `You have ${MAX_PENDING_CHANGES} changes waiting for review. Wait for those before sending more.` }, 409);
    }
    if (!(await spendBudget(db, `change-send:${session.userId}:${new Date().toISOString().slice(0, 10)}`, MAX_CHANGES_PER_DAY, 2 * 86_400))) {
      return json({ error: `You have sent ${MAX_CHANGES_PER_DAY} changes today. Try again tomorrow.` }, 429);
    }
    const member = await getUserById(db, session.userId);
    if (!member) return json({ error: 'Unauthorized' }, 401);
    const created = await createChange(db, session.userId, o.slug, cleanCreditName(member.displayName), clean.value);
    await notifyAllAdmins(db, {
      type: 'change_pending',
      title: `A change to ${o.title} to review`,
      body: `${clean.value.kind === 'left' ? 'Left' : 'Took office'}: ${clean.value.personEn || 'the holder'}, ${clean.value.date}`,
      linkHref: '/admin/office-changes',
    }).catch((e) => console.error('[api/offices/changes] notify failed', e));
    return json(created, 201);
  } catch (error) {
    if (officeChangesMissing(error)) return json({ error: 'Suggesting changes is not available yet. Try again shortly.' }, 503);
    console.error('[api/offices/changes] POST failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
