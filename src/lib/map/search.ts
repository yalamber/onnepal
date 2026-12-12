/** Place search over our own index: no third-party geocoder. */
import { kindLine, nearLine, type Sight, type SightKind } from '@/lib/sights/rules';

export type PlaceKind = 'province' | 'district' | 'city' | 'sight' | 'locallevel' | 'trek' | 'peak';

export interface Place {
  name: string;
  nameNe?: string;
  kind: PlaceKind;
  lon: number;
  lat: number;
  bbox?: [number, number, number, number]; // west, south, east, north (areas)
  detail?: string; // what tells same-named places apart
  slug?: string; // treks with a page: /treks/<slug>
  /** Other names it is looked for by ("Boudhanath"): searched, not shown. */
  alt?: string[];
  /** For a place to see: what kind, and its article in English Wikipedia. */
  sight?: SightKind;
  wiki?: string;
}

// A town before a sight of the same name (Lumbini); both before the 753 local levels.
const KIND_ORDER: PlaceKind[] = ['province', 'district', 'city', 'sight', 'locallevel', 'trek', 'peak'];

/** Lower-case, Latin diacritics removed (Dārchulā → darchula). */
export function normalizeName(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** 0 exact, 1 prefix, 2 prefix of a later word, 3 substring, -1 none. */
function matchRank(haystack: string, q: string): number {
  if (haystack === q) return 0;
  if (haystack.startsWith(q)) return 1;
  const at = haystack.indexOf(q);
  if (at < 0) return -1;
  return /[\s\-(/]/.test(haystack[at - 1]) ? 2 : 3;
}

export function searchPlaces(index: Place[], q: string, limit = 8): Place[] {
  const query = normalizeName(q);
  if (!query) return [];
  const hits: Array<{ place: Place; rank: number; order: number }> = [];
  index.forEach((place, order) => {
    const ranks = [matchRank(normalizeName(place.name), query)];
    if (place.nameNe) ranks.push(matchRank(normalizeName(place.nameNe), query));
    // Another name finds a place, but after any place whose own name starts with what was typed:
    // "shanti" is Shanti Stupa first, even if some other stupa is also known as Shanti.
    for (const alt of place.alt ?? []) { const r = matchRank(normalizeName(alt), query); if (r >= 0) ranks.push(r + 1.5); }
    const best = Math.min(...ranks.filter((r) => r >= 0));
    if (Number.isFinite(best)) hits.push({ place, rank: best, order });
  });
  hits.sort(
    (a, b) =>
      a.rank - b.rank ||
      KIND_ORDER.indexOf(a.place.kind) - KIND_ORDER.indexOf(b.place.kind) ||
      a.place.name.length - b.place.name.length ||
      a.order - b.order,
  );
  return hits.slice(0, limit).map((h) => h.place);
}

/**
 * The index with the places to see added (temples, lakes, heritage sites: /api/sights). The
 * search index file holds provinces, districts, local levels, treks, peaks and a few towns, and is
 * rebuilt from map data; sights come from their own list, so they are joined here, not written in.
 */
export function withSights(index: readonly Place[], sights: readonly Sight[]): Place[] {
  const out = [...index];
  for (const s of sights) {
    if (s.noPin) continue; // the Kathmandu Valley as a whole: not a place to go to
    out.push({
      name: s.name, kind: 'sight', lon: s.lon, lat: s.lat,
      ...(s.ne ? { nameNe: s.ne } : {}),
      detail: [kindLine(s), nearLine(s)].filter(Boolean).join(' · '),
      ...(s.alt?.length ? { alt: s.alt } : {}),
      sight: s.kind, wiki: s.wiki,
    });
  }
  return out;
}

/** The index with any town it lacks added (it has 27; the site lists more than twice that). */
export function withTowns(index: readonly Place[], towns: ReadonlyArray<{ name: string; lat: number; lon: number }>): Place[] {
  const have = new Set(index.filter((p) => p.kind === 'city').map((p) => normalizeName(p.name)));
  const out = [...index];
  for (const t of towns) {
    if (have.has(normalizeName(t.name))) continue;
    have.add(normalizeName(t.name));
    out.push({ name: t.name, kind: 'city', lon: t.lon, lat: t.lat, detail: 'Town' });
  }
  return out;
}
