/**
 * The photos that head trek and city pages. `index.json` is written by
 * `scripts/photos/build-photos.ts` from the hand-made choices in
 * `scripts/photos/picks.json`; do not edit it by hand.
 */
import index from './index.json';
import type { Photo } from './credit';

interface PhotoIndex { built: string; treks: Record<string, Photo>; cities: Record<string, Photo> }

const PHOTOS = index as PhotoIndex;

export const PHOTOS_BUILT: string = PHOTOS.built;

const own = (table: Record<string, Photo>, slug: string): Photo | null => (Object.hasOwn(table, slug) ? table[slug] : null);

export function trekPhoto(slug: string): Photo | null {
  return own(PHOTOS.treks, slug);
}

export function cityPhoto(slug: string): Photo | null {
  return own(PHOTOS.cities, slug);
}

export function allPhotos(): Array<{ kind: 'trek' | 'city'; slug: string; photo: Photo }> {
  return [
    ...Object.entries(PHOTOS.treks).map(([slug, photo]) => ({ kind: 'trek' as const, slug, photo })),
    ...Object.entries(PHOTOS.cities).map(([slug, photo]) => ({ kind: 'city' as const, slug, photo })),
  ];
}

export type { Photo } from './credit';
