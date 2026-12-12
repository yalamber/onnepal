/**
 * Places to see: the kinds, what each is called, and how a place is shown.
 * Pure and small, so the map, the page and the build script share it. It does
 * not import the list itself: the map fetches that, and must not also carry it.
 */
import type { Feature, FeatureCollection, Point } from 'geojson';

/** In the order that decides a place's kind when Wikidata gives it several. */
export const KINDS = [
  'heritage', 'park', 'square', 'stupa', 'monastery', 'buddhist-temple', 'temple',
  'palace', 'fort', 'museum', 'landmark', 'waterfall', 'cave', 'lake',
] as const;
export type SightKind = (typeof KINDS)[number];

export interface Sight {
  /** The Wikidata item. */
  id: string;
  name: string;
  kind: SightKind;
  lat: number;
  lon: number;
  /** Its article's title in English Wikipedia. */
  wiki: string;
  /** Its name in Nepali, from Wikidata, where it has one. */
  ne?: string;
  /** Other names people look for it by (Wikidata's English label and aliases, and a few added by hand): for search only. */
  alt?: string[];
  /** Other Nepali names and spellings (Wikidata's Nepali aliases): for search only. */
  altNe?: string[];
  /** 'site': a World Heritage property. 'zone': one of the Kathmandu Valley property's seven monument zones. */
  heritage?: 'site' | 'zone';
  /** Listed, but too large or vague for a pin (the Kathmandu Valley as a whole). */
  noPin?: boolean;
  /** Wikidata gives its position only to about a kilometre: the pin is near it, not on it. */
  rough?: boolean;
  /** The nearest town we know, when one is within 30 km, and how far. */
  near?: string;
  km?: number;
}

export const KIND_LABEL: Record<SightKind, string> = {
  heritage: 'World Heritage site', park: 'National park', square: 'Durbar square',
  stupa: 'Stupa', monastery: 'Monastery', 'buddhist-temple': 'Buddhist temple', temple: 'Temple',
  palace: 'Palace', fort: 'Fort', museum: 'Museum', landmark: 'Landmark', waterfall: 'Waterfall', cave: 'Cave', lake: 'Lake or pond',
};

/** The sections of the page and the map's four markers. */
export const GROUPS = [
  { key: 'sacred', title: 'Temples, stupas and monasteries', kinds: ['temple', 'stupa', 'monastery', 'buddhist-temple'] },
  { key: 'built', title: 'Palaces, squares, forts, museums and landmarks', kinds: ['square', 'palace', 'fort', 'museum', 'landmark'] },
  { key: 'water', title: 'Lakes and waterfalls', kinds: ['lake', 'waterfall'] },
  // 'heritage' (Lumbini, the Kathmandu Valley) has the page's first section to itself; here it only picks a marker.
  { key: 'wild', title: 'Caves and parks', kinds: ['cave', 'park', 'heritage'] },
] as const satisfies ReadonlyArray<{ key: string; title: string; kinds: readonly SightKind[] }>;
export type SightGroup = (typeof GROUPS)[number]['key'];

export function groupOf(kind: SightKind): SightGroup {
  return GROUPS.find((g) => (g.kinds as readonly SightKind[]).includes(kind))!.key;
}

/** "Temple, part of the Kathmandu Valley World Heritage site". */
export function kindLine(s: Pick<Sight, 'kind' | 'heritage'>): string {
  if (s.heritage === 'zone') return `${KIND_LABEL[s.kind]}, part of the Kathmandu Valley World Heritage site`;
  if (s.heritage === 'site' && s.kind !== 'heritage') return `${KIND_LABEL[s.kind]} and World Heritage site`;
  return KIND_LABEL[s.kind];
}

/**
 * "8 km from Pokhara", or "in Pokhara" within 2 km: a town is not a point, and its centre in our
 * table is one spot in it.
 */
export function nearLine(s: Pick<Sight, 'near' | 'km'>): string | null {
  if (!s.near || s.km == null) return null;
  return s.km <= 2 ? `in ${s.near}` : `${s.km} km from ${s.near}`;
}

export function wikipediaUrl(title: string): string {
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
}

/** The map opened on a place with the Sights layer on. */
export function sightMapHref(s: Pick<Sight, 'lat' | 'lon' | 'kind'>): string {
  // A park or a whole heritage site is seen from further out than a temple.
  const zoom = s.kind === 'park' ? 10 : s.kind === 'lake' || s.kind === 'heritage' ? 13 : 15;
  return `/map#map=${zoom}/${s.lat.toFixed(5)}/${s.lon.toFixed(5)}/0/0&b=streets&o=sights`;
}

/** True for a well-formed entry of the list (it also arrives over the network). */
export function isSight(v: unknown): v is Sight {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return typeof s.id === 'string' && typeof s.name === 'string' && typeof s.wiki === 'string'
    && typeof s.lat === 'number' && Number.isFinite(s.lat) && typeof s.lon === 'number' && Number.isFinite(s.lon)
    && (KINDS as readonly string[]).includes(s.kind as string);
}

/** The map's pins from /api/sights. */
export function sightsToGeoJSON(envelope: unknown): FeatureCollection<Point> {
  const list = (envelope as { sights?: unknown } | null)?.sights;
  const features: Feature<Point>[] = [];
  for (const s of Array.isArray(list) ? list : []) {
    if (!isSight(s) || s.noPin) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
      properties: {
        id: s.id,
        name: s.name,
        ne: s.ne ?? '',
        group: groupOf(s.kind),
        what: kindLine(s),
        near: nearLine(s) ?? '',
        wiki: s.wiki,
        heritage: s.heritage ? 1 : 0,
        rough: s.rough ? 1 : 0,
      },
    });
  }
  return { type: 'FeatureCollection', features };
}
