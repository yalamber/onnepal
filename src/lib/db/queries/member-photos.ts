import { and, count, desc, eq, isNotNull, ne } from 'drizzle-orm';
import { memberPhotos } from '../schema';
import type { Database } from '../index';
import type { MemberPhoto, MemberPhotoStatus } from '@/lib/member-photos';
import { placeLabel } from '@/lib/member-photo-places';

const now = () => Math.floor(Date.now() / 1000);

/** True when the table has not been created yet (code deployed before the migration). */
export function memberPhotosMissing(err: unknown): boolean {
  for (let e: unknown = err, depth = 0; e instanceof Error && depth < 5; e = e.cause, depth++) {
    if (/no such table: member_photos\b/.test(e.message)) return true;
  }
  return false;
}

/** What the public gets: the published copy and the credit; no member id, no private copy. */
const publicColumns = {
  id: memberPhotos.id,
  key: memberPhotos.publicKey,
  w: memberPhotos.width,
  h: memberPhotos.height,
  caption: memberPhotos.caption,
  takenOn: memberPhotos.takenOn,
  place: memberPhotos.place,
  by: memberPhotos.creditName,
  publishedAt: memberPhotos.reviewedAt,
};

function shape(r: { id: string; key: string | null; w: number; h: number; caption: string; takenOn: string | null; place: string | null; by: string; publishedAt: number | null }): MemberPhoto {
  return { ...r, key: r.key ?? '', by: r.by || 'a member', placeName: placeLabel(r.place), publishedAt: r.publishedAt ?? 0 };
}

const published = and(eq(memberPhotos.status, 'approved'), isNotNull(memberPhotos.publicKey));

export async function countPendingPhotos(db: Database, userId: string): Promise<number> {
  const rows = await db.select({ c: count() }).from(memberPhotos).where(and(eq(memberPhotos.userId, userId), eq(memberPhotos.status, 'pending')));
  return Number(rows[0]?.c ?? 0);
}

export async function createPhoto(
  db: Database,
  input: { id: string; userId: string; place: string | null; caption: string; takenOn: string | null; width: number; height: number; privateKey: string; creditName: string },
): Promise<void> {
  const t = now();
  await db.insert(memberPhotos).values({ ...input, status: 'pending', featured: false, agreedAt: t, createdAt: t });
}

/** Published photos, newest first, for the gallery or one place. Empty if the table is not there yet. */
export async function listPublishedPhotos(db: Database, opts: { place?: string; limit?: number } = {}): Promise<MemberPhoto[]> {
  try {
    const rows = await db.select(publicColumns).from(memberPhotos)
      .where(opts.place ? and(published, eq(memberPhotos.place, opts.place)) : published)
      .orderBy(desc(memberPhotos.reviewedAt)).limit(Math.min(opts.limit ?? 60, 200));
    return rows.map(shape);
  } catch (err) {
    if (!memberPhotosMissing(err)) console.error('[member photos] list failed', err);
    return [];
  }
}

/** The places that have published photos, with how many, for the gallery's filter. */
export async function publishedPlaces(db: Database): Promise<Array<{ place: string; n: number }>> {
  try {
    const rows = await db.select({ place: memberPhotos.place, n: count() }).from(memberPhotos)
      .where(and(published, isNotNull(memberPhotos.place))).groupBy(memberPhotos.place);
    return rows.filter((r): r is { place: string; n: number } => !!r.place).map((r) => ({ place: r.place, n: Number(r.n) }));
  } catch (err) {
    if (!memberPhotosMissing(err)) console.error('[member photos] places failed', err);
    return [];
  }
}

/** A place's published photos, and the one chosen to head its page, if any. */
export async function placePhotos(db: Database, place: string): Promise<{ featured: MemberPhoto | null; photos: MemberPhoto[] }> {
  try {
    const rows = await db.select({ ...publicColumns, featured: memberPhotos.featured }).from(memberPhotos)
      .where(and(published, eq(memberPhotos.place, place))).orderBy(desc(memberPhotos.featured), desc(memberPhotos.reviewedAt)).limit(25);
    const featuredRow = rows.find((r) => r.featured);
    return {
      featured: featuredRow ? shape(featuredRow) : null,
      photos: rows.filter((r) => !r.featured).map(shape),
    };
  } catch (err) {
    if (!memberPhotosMissing(err)) console.error('[member photos] place failed', err);
    return { featured: null, photos: [] };
  }
}

export interface OwnPhoto { id: string; caption: string; place: string | null; placeName: string | null; status: MemberPhotoStatus; featured: boolean; createdAt: number; key: string | null }

export async function listOwnPhotos(db: Database, userId: string): Promise<OwnPhoto[]> {
  const rows = await db.select({
    id: memberPhotos.id, caption: memberPhotos.caption, place: memberPhotos.place, status: memberPhotos.status,
    featured: memberPhotos.featured, createdAt: memberPhotos.createdAt, key: memberPhotos.publicKey,
  }).from(memberPhotos).where(eq(memberPhotos.userId, userId)).orderBy(desc(memberPhotos.createdAt)).limit(100);
  return rows.map((r) => ({ ...r, status: r.status as MemberPhotoStatus, placeName: placeLabel(r.place) }));
}

/** Who may see a photo's private copy, and where it is. */
export async function photoStorage(db: Database, id: string): Promise<{ userId: string; status: MemberPhotoStatus; privateKey: string; publicKey: string | null; place: string | null; width: number; height: number } | null> {
  const rows = await db.select({
    userId: memberPhotos.userId, status: memberPhotos.status, privateKey: memberPhotos.privateKey, publicKey: memberPhotos.publicKey,
    place: memberPhotos.place, width: memberPhotos.width, height: memberPhotos.height,
  }).from(memberPhotos).where(eq(memberPhotos.id, id)).limit(1);
  return rows[0] ? { ...rows[0], status: rows[0].status as MemberPhotoStatus } : null;
}

/** Deletes the member's own photo record; returns its storage so the copies can be deleted, or null if it is not theirs. */
export async function deleteOwnPhoto(db: Database, userId: string, id: string): Promise<{ privateKey: string; publicKey: string | null } | null> {
  const rows = await db.delete(memberPhotos).where(and(eq(memberPhotos.id, id), eq(memberPhotos.userId, userId)))
    .returning({ privateKey: memberPhotos.privateKey, publicKey: memberPhotos.publicKey });
  return rows[0] ?? null;
}

export interface QueuedPhoto { id: string; caption: string; place: string | null; placeName: string | null; takenOn: string | null; w: number; h: number; by: string; status: MemberPhotoStatus; featured: boolean; createdAt: number; publicKey: string | null }

export async function listPhotosByStatus(db: Database, status: MemberPhotoStatus): Promise<QueuedPhoto[]> {
  const rows = await db.select({
    id: memberPhotos.id, caption: memberPhotos.caption, place: memberPhotos.place, takenOn: memberPhotos.takenOn,
    w: memberPhotos.width, h: memberPhotos.height, by: memberPhotos.creditName, status: memberPhotos.status,
    featured: memberPhotos.featured, createdAt: memberPhotos.createdAt, publicKey: memberPhotos.publicKey,
  }).from(memberPhotos).where(eq(memberPhotos.status, status)).orderBy(desc(memberPhotos.createdAt)).limit(100);
  return rows.map((r) => ({ ...r, status: r.status as MemberPhotoStatus, placeName: placeLabel(r.place) }));
}

/** Set the outcome of a review and where the public copy is (null when not published). */
export async function setPhotoReview(
  db: Database, id: string, adminId: string, status: 'approved' | 'rejected', publicKey: string | null,
): Promise<void> {
  await db.update(memberPhotos)
    .set({ status, publicKey, reviewedAt: now(), reviewedBy: adminId, ...(status === 'rejected' ? { featured: false } : {}) })
    .where(eq(memberPhotos.id, id));
}

export async function photoForNotice(db: Database, id: string): Promise<{ userId: string; caption: string; place: string | null } | null> {
  const rows = await db.select({ userId: memberPhotos.userId, caption: memberPhotos.caption, place: memberPhotos.place })
    .from(memberPhotos).where(eq(memberPhotos.id, id)).limit(1);
  return rows[0] ?? null;
}

/** Make a published photo the one that heads its place's page (or stop it). One per place. */
export async function setFeatured(db: Database, id: string, place: string, on: boolean): Promise<void> {
  if (on) {
    await db.batch([
      db.update(memberPhotos).set({ featured: false }).where(and(eq(memberPhotos.place, place), ne(memberPhotos.id, id))),
      db.update(memberPhotos).set({ featured: true }).where(eq(memberPhotos.id, id)),
    ]);
  } else {
    await db.update(memberPhotos).set({ featured: false }).where(eq(memberPhotos.id, id));
  }
}
