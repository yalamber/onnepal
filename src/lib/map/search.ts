/** Place search over our own index: no third-party geocoder. */

export type PlaceKind = 'province' | 'district' | 'city' | 'locallevel' | 'trek' | 'peak';

export interface Place {
  name: string;
  nameNe?: string;
  kind: PlaceKind;
  lon: number;
  lat: number;
  bbox?: [number, number, number, number]; // west, south, east, north (areas)
  detail?: string; // what tells same-named places apart
  slug?: string; // treks with a page: /treks/<slug>
}

const KIND_ORDER: PlaceKind[] = ['province', 'district', 'city', 'locallevel', 'trek', 'peak'];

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
