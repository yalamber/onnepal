/**
 * The photo gallery's own shapes and small rules. No imports: the gallery
 * runs in the browser, and the trek and city tables it is built from
 * (gallery-items.ts) stay on the server.
 */

export type GalleryGroup = 'trek' | 'nepal' | 'abroad';
export type GalleryShow = 'all' | GalleryGroup | 'members';

export interface GalleryItem {
  id: string;
  /** Our 800 px copy, for the grid. */
  small: string;
  /** Our 1600 px copy, for the viewer. */
  large: string;
  w: number;
  h: number;
  caption: string;
  /** "trek:<slug>" or "city:<slug>"; null for a member photo tagged to no place. */
  place: string | null;
  placeName: string | null;
  placeHref: string | null;
  group: GalleryGroup | null;
  /** A member's own photo, or one chosen from Wikimedia Commons for a page. */
  from: 'member' | 'commons';
  /** Who to credit. May be '' for a public-domain Commons photo. */
  by: string;
  licence: string;
  licenceUrl: string;
  /** The file's page on Wikimedia Commons; null for a member photo. */
  source: string | null;
  /** "October 2026", when the member gave it. */
  taken: string | null;
}

export const SHOW_LABEL: Record<GalleryShow, string> = { all: 'All', trek: 'Treks', nepal: 'Towns in Nepal', abroad: 'Cities abroad', members: 'From members' };
export const SHOWS: GalleryShow[] = ['all', 'trek', 'nepal', 'abroad', 'members'];

export function parseShow(v: unknown): GalleryShow {
  return typeof v === 'string' && (SHOWS as string[]).includes(v) ? (v as GalleryShow) : 'all';
}

export function filterGallery(items: GalleryItem[], f: { show: GalleryShow; place: string }): GalleryItem[] {
  return items.filter((i) =>
    (f.show === 'all' || (f.show === 'members' ? i.from === 'member' : i.group === f.show)) && (!f.place || i.place === f.place));
}

export function galleryCounts(items: GalleryItem[]): Record<GalleryShow, number> {
  const n: Record<GalleryShow, number> = { all: items.length, trek: 0, nepal: 0, abroad: 0, members: 0 };
  for (const i of items) {
    if (i.group) n[i.group] += 1;
    if (i.from === 'member') n.members += 1;
  }
  return n;
}

/** The credit as one line of text (the viewer adds the links). */
export function creditText(i: Pick<GalleryItem, 'by' | 'licence' | 'from'>): string {
  const who = [i.by, i.licence].filter(Boolean).join(', ');
  return i.from === 'commons' ? `Photo: ${who}, via Wikimedia Commons` : `Photo: ${who}`;
}

/** The credit as it fits on a tile: who and under what licence. The viewer and the tile's label carry the rest. */
export function tileCredit(i: Pick<GalleryItem, 'by' | 'licence'>): string {
  return [i.by, i.licence].filter(Boolean).join(', ');
}

/** "https://commons.wikimedia.org/wiki/File:A_b.jpg" → "A b.jpg": the work's title, which older CC licences ask to be given. */
export function commonsFileName(source: string | null): string {
  if (!source) return '';
  try {
    return decodeURIComponent(source.split('/wiki/File:')[1] ?? '').replace(/_/g, ' ');
  } catch {
    return '';
  }
}

/** A shuffle that gives the same order for the same seed: the gallery is reshuffled once a day, not on every visit. */
export function seededShuffle<T>(list: T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const next = () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Pins sorted into places: those at the same coordinates together, in the
 * order they came, each place where its first pin was. Used by the map,
 * where photos of one town would otherwise sit exactly on top of each other.
 */
export function groupAt<T extends { lat: number; lon: number }>(pins: T[]): T[][] {
  const places = new Map<string, T[]>();
  for (const p of pins) {
    const at = `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
    const group = places.get(at);
    if (group) group.push(p); else places.set(at, [p]);
  }
  return [...places.values()];
}
