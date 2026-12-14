/**
 * The photos that head trek and city pages, and the covers of voices articles chosen from Commons. `index.json` is written by
 * `scripts/photos/build-photos.ts` from the hand-made choices in
 * `scripts/photos/picks.json`; do not edit it by hand.
 */
import index from './index.json';
import type { Photo } from './credit';

interface PhotoIndex { built: string; treks: Record<string, Photo>; cities: Record<string, Photo>; voices?: Record<string, Photo> }

const PHOTOS = index as PhotoIndex;

export const PHOTOS_BUILT: string = PHOTOS.built;

const own = (table: Record<string, Photo>, slug: string): Photo | null => (Object.hasOwn(table, slug) ? table[slug] : null);

export function trekPhoto(slug: string): Photo | null {
  return own(PHOTOS.treks, slug);
}

export function cityPhoto(slug: string): Photo | null {
  return own(PHOTOS.cities, slug);
}

/** A voices article's cover from Commons, chosen by hand; it takes the place of the cover stored with the article. */
export function voicePhoto(slug: string): Photo | null {
  return own(PHOTOS.voices ?? {}, slug);
}

/** The cover to show for a voices article: its Commons photo at the width asked for, else the one stored with it. */
export function voiceCoverKey(slug: string, stored: string | null, width: 800 | 1600): string | null {
  const p = voicePhoto(slug);
  return p ? `${p.key}-${width}.jpg` : stored;
}

/** Every voices cover from Commons (not in the gallery, which shows trek and city photos). */
export function allVoicePhotos(): Array<{ slug: string; photo: Photo }> {
  return Object.entries(PHOTOS.voices ?? {}).map(([slug, photo]) => ({ slug, photo }));
}

export function allPhotos(): Array<{ kind: 'trek' | 'city'; slug: string; photo: Photo }> {
  return [
    ...Object.entries(PHOTOS.treks).map(([slug, photo]) => ({ kind: 'trek' as const, slug, photo })),
    ...Object.entries(PHOTOS.cities).map(([slug, photo]) => ({ kind: 'city' as const, slug, photo })),
  ];
}

export type { Photo } from './credit';
