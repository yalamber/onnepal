import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSession } from '@/lib/auth/session';
import { json } from '@/lib/helpers/routes-api';
import { notifyAllAdmins } from '@/lib/db/queries/notifications';
import { getUserById } from '@/lib/db/queries/users';
import { countPendingPhotos, createPhoto, memberPhotosMissing, placePhotos } from '@/lib/db/queries/member-photos';
import { MAX_PENDING_PHOTOS, checkUpload, cleanPhotoCaption, cleanTakenOn } from '@/lib/member-photos';
import { parsePlace } from '@/lib/member-photo-places';
import { jpegSize, stripJpegMetadata } from '@/lib/jpeg';
import { cleanCreditName } from '@/lib/treks/shared';
import { deleteCopies, newPrivateBase, putPrivateCopies } from '@/lib/helpers/member-photo-storage';

/** Two copies of at most 2.5 MB and 0.7 MB, and the fields: well under this. */
const MAX_REQUEST_BYTES = 3_600_000;

/**
 * A place's published member photos, and the one chosen to head its page:
 * `?place=trek:<slug>` or `city:<slug>`. Read fresh every time, so a photo
 * that is withdrawn or taken down is gone at once.
 */
export async function GET(request: Request) {
  const place = parsePlace(new URL(request.url).searchParams.get('place'));
  if (!place || place === 'invalid') return json({ featured: null, photos: [] });
  return json(await placePhotos(getDb(getD1Database()), `${place.kind}:${place.slug}`));
}

/**
 * The request body, read with a running count and abandoned past `max`
 * bytes, whatever the request says its length is; null when too large.
 */
async function readCapped(request: Request, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength; }
  return out;
}

async function readJpeg(v: FormDataEntryValue | null): Promise<Uint8Array | null> {
  if (!v || typeof v === 'string') return null;
  return new Uint8Array(await v.arrayBuffer());
}

/**
 * Share a photo (multipart): `large` and `small` JPEG copies made in the
 * browser, `caption`, `place?`, `takenOn?`, `agreed=yes`. It waits for an
 * admin; nothing is public until it is published.
 */
export async function POST(request: Request) {
  let stored: string | null = null;
  try {
    const session = await getSession();
    if (!session) return json({ error: 'Sign in again to share a photo.' }, 401);
    // Browsers always say how long a form is; a request that does not is refused, and the body
    // is counted as it is read in any case, so nothing larger than the limit is held in memory.
    const declared = request.headers.get('content-length');
    if (!declared) return json({ error: 'Send the photo from the form.' }, 411);
    if (Number(declared) > MAX_REQUEST_BYTES) return json({ error: 'The photo is too large to send. Choose it again.' }, 413);
    const raw = await readCapped(request, MAX_REQUEST_BYTES);
    if (!raw) return json({ error: 'The photo is too large to send. Choose it again.' }, 413);

    let form: FormData;
    try {
      form = await new Response(raw, { headers: { 'Content-Type': request.headers.get('content-type') ?? '' } }).formData();
    } catch {
      return json({ error: 'Send the photo as a form.' }, 400);
    }
    // The licence and the people in it are confirmed here, not only on the form.
    if (form.get('agreed') !== 'yes') return json({ error: 'Confirm that the photo is yours to share under CC BY 4.0.' }, 400);
    const caption = cleanPhotoCaption(form.get('caption'));
    if (!caption) return json({ error: 'Give the photo a caption of 3 to 140 characters.' }, 400);
    const takenOn = cleanTakenOn(form.get('takenOn'), new Date());
    if (takenOn == null) return json({ error: 'Give the month it was taken, or leave it out.' }, 400);
    const place = parsePlace(form.get('place'));
    if (place === 'invalid') return json({ error: 'Choose a place from the list, or leave it out.' }, 400);

    const largeRaw = await readJpeg(form.get('large'));
    const smallRaw = await readJpeg(form.get('small'));
    // Whatever the browser sent, keep no camera data (it can hold the GPS position).
    const large = largeRaw && stripJpegMetadata(largeRaw);
    const small = smallRaw && stripJpegMetadata(smallRaw);
    const ls = large && jpegSize(large);
    const ss = small && jpegSize(small);
    if (!large || !small || !ls || !ss) return json({ error: 'That photo could not be read. Choose it again.' }, 400);
    const problem = checkUpload({ large: { w: ls.width, h: ls.height, bytes: large.length }, small: { w: ss.width, h: ss.height, bytes: small.length } });
    if (problem) return json({ error: problem }, 400);

    const db = getDb(getD1Database());
    if ((await countPendingPhotos(db, session.userId)) >= MAX_PENDING_PHOTOS) {
      return json({ error: `You have ${MAX_PENDING_PHOTOS} photos waiting for review. Wait for those before sending more.` }, 409);
    }
    const member = await getUserById(db, session.userId);
    if (!member) return json({ error: 'Sign in again to share a photo.' }, 401);

    const id = crypto.randomUUID();
    stored = newPrivateBase(id);
    await putPrivateCopies(stored, large, small);
    await createPhoto(db, {
      id, userId: session.userId, place: place ? `${place.kind}:${place.slug}` : null, caption, takenOn: takenOn || null,
      width: ls.width, height: ls.height, privateKey: stored, creditName: cleanCreditName(member.displayName),
    });
    stored = null; // kept: the record points at it
    await notifyAllAdmins(db, {
      type: 'photo_pending', title: 'New photo to review', body: place ? `${caption} (${place.name})` : caption, linkHref: '/admin/photos',
    }).catch((e) => console.error('[api/photos] notify failed', e));
    return json({ id }, 201);
  } catch (error) {
    if (stored) await deleteCopies(stored).catch(() => {});
    if (memberPhotosMissing(error)) return json({ error: 'Sharing photos is not available yet. Try again shortly.' }, 503);
    console.error('[api/photos] POST failed', error);
    return json({ error: 'Internal server error' }, 500);
  }
}
