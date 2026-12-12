/** Place search over our own index: no third-party geocoder. */
import { KIND_LABEL, isSight, nearLine, type SightKind } from '@/lib/sights/rules';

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
  /** Its position is known only to about a kilometre. */
  rough?: boolean;
}

// A town before a sight of the same name (Lumbini); both before the 753 local levels.
const KIND_ORDER: PlaceKind[] = ['province', 'district', 'city', 'sight', 'locallevel', 'trek', 'peak'];

/** Lower-case, Latin diacritics removed (Dārchulā → darchula). */
export function normalizeName(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Spellings that are the same word to a reader: ब and व (दरबार, दरवार), the two nasal marks
 * (काठमाडौं, काठमाडौँ), and an apostrophe or not (Devi's, Devis).
 */
function fold(s: string): string {
  return normalizeName(s).replace(/व/g, 'ब').replace(/ँ/g, 'ं').replace(/['’]/g, '');
}

/** Run together: "changunarayan" is "Changu Narayan", "फेवाताल" is "फेवा ताल". */
const squash = (s: string) => s.replace(/[\s\-,()]/g, '');

/** 0 exact, 1 prefix, 2 prefix of a later word, 3 substring, -1 none. */
function matchRank(haystack: string, q: string): number {
  if (haystack === q) return 0;
  if (haystack.startsWith(q)) return 1;
  const at = haystack.indexOf(q);
  if (at >= 0) return /[\s\-(/]/.test(haystack[at - 1]) ? 2 : 3;
  // The same letters with the spaces taken out, either side: a little behind a match as written.
  const h = squash(haystack), n = squash(q);
  if (n.length >= 4 && h.startsWith(n)) return 2.2;
  if (n.length >= 4 && h.includes(n)) return 3.2;
  return -1;
}

const words = (s: string) => s.split(/[\s\-,()/]+/).filter(Boolean);

export function searchPlaces(index: Place[], q: string, limit = 8): Place[] {
  const query = fold(q);
  if (!query) return [];
  const tokens = words(query);
  const hits: Array<{ place: Place; rank: number; order: number }> = [];
  index.forEach((place, order) => {
    const ranks = [matchRank(fold(place.name), query)];
    if (place.nameNe) ranks.push(matchRank(fold(place.nameNe), query));
    // Another name finds a place, but after any place whose own name starts with what was typed:
    // "shanti" is Shanti Stupa first, even if some other stupa is also known as Shanti.
    for (const alt of place.alt ?? []) { const r = matchRank(fold(alt), query); if (r >= 0) ranks.push(r + 1.5); }
    let best = Math.min(...ranks.filter((r) => r >= 0));
    if (!Number.isFinite(best) && tokens.length > 1) {
      // Several words, in any order, each starting a word of one of its names or of what it is
      // ("boudhanath stupa", "lake phewa"). Last, after every match on a name as written.
      const pool = words(fold([place.name, place.nameNe ?? '', ...(place.alt ?? []), place.sight ? KIND_LABEL[place.sight] : ''].join(' ')));
      if (tokens.every((t) => pool.some((w) => w.startsWith(t)))) best = 5;
    }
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
export function withSights(index: readonly Place[], sights: readonly unknown[]): Place[] {
  const out = [...index];
  for (const s of sights) {
    // The list comes over the network: anything that is not a sight is passed over, not fatal.
    if (!isSight(s) || s.noPin) continue; // noPin: the Kathmandu Valley as a whole, not a place to go to
    const names = [...(s.alt ?? []), ...(s.altNe ?? [])];
    out.push({
      name: s.name, kind: 'sight', lon: s.lon, lat: s.lat,
      ...(s.ne ? { nameNe: s.ne } : {}),
      // Short, for one line in the results: the pin's own card has the long form.
      detail: [KIND_LABEL[s.kind], s.heritage ? 'World Heritage' : null, nearLine(s), s.rough ? 'position approximate' : null].filter(Boolean).join(' · '),
      ...(names.length ? { alt: names } : {}),
      sight: s.kind, wiki: s.wiki,
      ...(s.rough ? { rough: true } : {}),
    });
  }
  return out;
}

/** The index with any town it lacks added (it has 27; the site lists more than twice that). */
export function withTowns(index: readonly Place[], towns: ReadonlyArray<{ name: string; lat: number; lon: number; detail?: string }>): Place[] {
  const have = new Set(index.filter((p) => p.kind === 'city').map((p) => normalizeName(p.name)));
  const out = [...index];
  for (const t of towns) {
    if (have.has(normalizeName(t.name))) continue;
    have.add(normalizeName(t.name));
    out.push({ name: t.name, kind: 'city', lon: t.lon, lat: t.lat, ...(t.detail ? { detail: t.detail } : {}) });
  }
  return out;
}
