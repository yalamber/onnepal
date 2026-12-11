import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { getUserById } from '@/lib/db/queries/users';
import { memberPhotosMissing, photoStorage } from '@/lib/db/queries/member-photos';
import { memberPhotoUrl } from '@/lib/member-photos';
import { getCopy } from '@/lib/helpers/member-photo-storage';

const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'private, no-store' } });

/**
 * A photo's picture for its owner and for admins (`?size=800|1600`),
 * whatever its status; a published photo for anyone, by redirect to its
 * public copy. Unpublished photos are never served to anyone else.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const size = new URL(request.url).searchParams.get('size') === '1600' ? 1600 : 800;
    const db = getDb(getD1Database());
    const photo = await photoStorage(db, id);
    if (!photo) return notFound();
    if (photo.status === 'approved' && photo.publicKey) {
      return Response.redirect(memberPhotoUrl(photo.publicKey, size), 302);
    }
    const session = await getSession();
    if (!session) return notFound();
    if (session.userId !== photo.userId && !(await getUserById(db, session.userId))?.isAdmin) return notFound();
    const obj = await getCopy(photo.privateKey, size);
    if (!obj) return notFound();
    return new Response(obj.body as ReadableStream, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch (error) {
    if (memberPhotosMissing(error)) return notFound();
    console.error('[api/photos/image] GET failed', error);
    return new Response('Error', { status: 500 });
  }
}
