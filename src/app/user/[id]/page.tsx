import { redirect } from 'next/navigation';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getUserById } from '@/lib/db/queries/users';
import { userRedirectTarget } from '@/lib/user-redirect';

/** An old address for a member: on to their profile, or the homepage when there is none. */
export default async function UserRedirectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let target = '/';
  try {
    target = userRedirectTarget(await getUserById(getDb(getD1Database()), id));
  } catch (err) {
    console.error('[user] lookup failed', err);
  }
  // Outside the try: redirect() works by throwing, and a catch around it swallows the redirect.
  redirect(target);
}
