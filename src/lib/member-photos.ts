/**
 * Photos members share. A member chooses a photo; their browser makes two
 * JPEG copies (at most 1600 and 800 pixels on the long side), which also
 * drops the camera data, GPS position included; the server checks them,
 * strips any camera data left, and keeps them private until an admin
 * publishes the photo. Published photos are CC BY 4.0, credited to the
 * member's display name as it was when they shared it.
 *
 * Kept free of the trek and city tables so the browser can use it; places
 * are in `member-photo-places.ts`.
 */
import { cleanPlainText, hasWords } from './plain-text';

export type MemberPhotoStatus = 'pending' | 'approved' | 'rejected';

/** A photo smaller than this on its long side is too small for a page. */
export const MIN_LONG_EDGE = 1200;
export const LARGE_EDGE = 1600;
export const SMALL_EDGE = 800;
/** A member may have this many photos waiting for review at once. */
export const MAX_PENDING_PHOTOS = 5;
export const MAX_CAPTION = 140;
const MAX_ASPECT = 3;
const MAX_LARGE_BYTES = 2_500_000;
const MAX_SMALL_BYTES = 700_000;

/** A published member photo as pages show it. */
export interface MemberPhoto {
  id: string;
  /** Public copy, without size or extension: see memberPhotoUrl. */
  key: string;
  w: number;
  h: number;
  caption: string;
  takenOn: string | null;
  place: string | null;
  placeName: string | null;
  by: string;
  publishedAt: number;
}

/** The two copies to make from a photo of this size; null if it is too small or a strip. */
export function resizePlan(w: number, h: number): { large: { w: number; h: number }; small: { w: number; h: number } } | null {
  const long = Math.max(w, h);
  const short = Math.min(w, h);
  if (!(short > 0) || long < MIN_LONG_EDGE || long / short > MAX_ASPECT) return null;
  const at = (edge: number) => {
    const k = Math.min(1, edge / long);
    return { w: Math.round(w * k), h: Math.round(h * k) };
  };
  return { large: at(LARGE_EDGE), small: at(SMALL_EDGE) };
}

/** Why the two uploaded copies are not what the browser was asked to make, or null when they are. */
export function checkUpload(u: { large: { w: number; h: number; bytes: number }; small: { w: number; h: number; bytes: number } }): string | null {
  const longL = Math.max(u.large.w, u.large.h);
  const longS = Math.max(u.small.w, u.small.h);
  if (longL < MIN_LONG_EDGE || longL > LARGE_EDGE || longS < SMALL_EDGE - 10 || longS > SMALL_EDGE) {
    return 'The photo came through at the wrong size. Choose it again.';
  }
  const shape = (x: { w: number; h: number }) => x.w / x.h;
  if (Math.abs(shape(u.large) - shape(u.small)) / shape(u.large) > 0.02 || Math.max(shape(u.large), 1 / shape(u.large)) > MAX_ASPECT) {
    return 'The two copies of the photo are not the same shape. Choose it again.';
  }
  if (u.large.bytes > MAX_LARGE_BYTES || u.small.bytes > MAX_SMALL_BYTES) return 'The photo is too large to send. Choose it again.';
  return null;
}

/** One line, 3 to 140 characters, in words; null otherwise. */
export function cleanPhotoCaption(v: unknown): string | null {
  const s = cleanPlainText(v, false);
  return s.length >= 3 && s.length <= MAX_CAPTION && hasWords(s) ? s : null;
}

/** "YYYY-MM" for the month it was taken, '' when not given, null when not a month that has happened. */
export function cleanTakenOn(v: unknown, now: Date): string | null {
  if (v == null || v === '') return '';
  if (typeof v !== 'string') return null;
  const m = /^(\d{4})-(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const [y, mo] = [Number(m[1]), Number(m[2])];
  if (mo < 1 || mo > 12 || y < 1900) return null;
  if (y * 12 + mo > now.getUTCFullYear() * 12 + now.getUTCMonth() + 1) return null;
  return `${m[1]}-${m[2]}`;
}

/** Only a landscape photo can head a page (the page crops to 3:2). */
export function canFeature(w: number, h: number): boolean {
  return w / h >= 1.25;
}

export function memberPhotoUrl(key: string, size: 800 | 1600): string {
  return `https://images.onnepal.com/${key}-${size}.jpg`;
}

/**
 * The month a photo was taken, from the form's two menus: "2025-10" when
 * both are chosen, '' when neither is, null when only one is (the form
 * then asks for the other).
 */
export function takenOnFromParts(month: string, year: string): string | null {
  if (!month && !year) return '';
  if (!/^(0[1-9]|1[0-2])$/.test(month) || !/^\d{4}$/.test(year)) return null;
  return `${year}-${month}`;
}

/** "2025-10" → "October 2025" */
export function takenOnLabel(v: string | null): string | null {
  if (!v) return null;
  const [y, m] = v.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Where private copies live in R2. Never served by /api/images; their names carry a random part. */
export const PRIVATE_PHOTO_PREFIX = 'member-photos-private/';
export const PUBLIC_PHOTO_PREFIX = 'photos/members/';

export const MEMBER_LICENCE = { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' };
