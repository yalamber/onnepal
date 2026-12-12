/**
 * Overpass API JSON → GeoJSON for the map's OSM-derived overlays (trekking
 * routes, peaks, health facilities, everyday essentials). Used by scripts/map/fetch-overlays.ts.
 * Data © OpenStreetMap contributors, ODbL.
 */
import type { Feature, FeatureCollection, MultiLineString, Point } from 'geojson';
import { lineLengthMeters, type LngLat } from './geo';

type Tags = Record<string, string | undefined>;

const DEVANAGARI = /[ऀ-ॿ]/;

/**
 * The part of a name the map can draw as a label. MapLibre has no text
 * shaping, so Devanagari, Tibetan or Chinese would come out as broken glyphs;
 * those names are shown in popups (browser-rendered) instead.
 */
export function latinLabel(name: string | null | undefined): string | null {
  if (!name) return null;
  const latin = name
    .replace(/[^\u0020-\u024F\u1E00-\u1EFF\u2010-\u2019]+/g, ' ') // keep Latin, digits, punctuation
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–,;:/|]+|[\s\-–,;:/|]+$/g, '')
    .replace(/^\((.*)\)$/, '$1')
    .trim();
  return (latin.match(/\p{L}/gu)?.length ?? 0) >= 2 ? latin : null;
}

function names(tags: Tags): { name: string | null; name_ne: string | null; label: string | null } {
  const name = (tags['name:en'] ?? tags.name ?? null)?.trim() || null;
  const ne = tags['name:ne'] ?? (tags.name && DEVANAGARI.test(tags.name) ? tags.name : null);
  return { name, name_ne: ne?.trim() || null, label: latinLabel(name) };
}

function elementsOf(json: unknown): Array<Record<string, unknown>> {
  const els = (json as { elements?: unknown } | null)?.elements;
  return Array.isArray(els) ? (els as Array<Record<string, unknown>>) : [];
}

/** OSM `ele` → metres ("8848.86 m", "5,364"); null when unusable. */
export function parseEle(raw: string | undefined): number | null {
  if (!raw) return null;
  const m = raw.replace(/,/g, '').match(/^\s*(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const v = Number(m[1]);
  return Number.isFinite(v) && v > -500 && v < 9000 ? v : null;
}

/** `route=hiking` relations fetched with `out geom` → one MultiLineString each. */
export function overpassRoutesToGeoJSON(json: unknown): FeatureCollection<MultiLineString> {
  const features: Feature<MultiLineString>[] = [];
  for (const el of elementsOf(json)) {
    if (el.type !== 'relation' || !Array.isArray(el.members)) continue;
    const lines: LngLat[][] = [];
    for (const m of el.members as Array<{ type?: string; geometry?: Array<{ lat?: number; lon?: number }> }>) {
      if (m.type !== 'way' || !Array.isArray(m.geometry)) continue;
      const line = m.geometry
        .filter((p) => typeof p?.lat === 'number' && typeof p?.lon === 'number')
        .map((p) => [p.lon as number, p.lat as number] as LngLat);
      if (line.length >= 2) lines.push(line);
    }
    if (lines.length === 0) continue;
    const km = lines.reduce((sum, l) => sum + lineLengthMeters(l), 0) / 1000;
    features.push({
      type: 'Feature',
      geometry: { type: 'MultiLineString', coordinates: lines },
      properties: { ...names((el.tags ?? {}) as Tags), length_km: Math.round(km * 10) / 10, osm_id: el.id as number },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** Nodes → points. Peaks carry `ele`; health facilities carry `type`. */
export function overpassPointsToGeoJSON(json: unknown, kind: 'peak' | 'health'): FeatureCollection<Point> {
  const features: Feature<Point>[] = [];
  // Named health facilities already taken, to drop one mapped twice (as a point and as its building).
  const taken: Array<{ name: string; lat: number; lon: number }> = [];
  for (const el of elementsOf(json)) {
    // `out center` gives ways/relations a centre point.
    const center = el.center as { lat?: number; lon?: number } | undefined;
    const lat = typeof el.lat === 'number' ? el.lat : center?.lat;
    const lon = typeof el.lon === 'number' ? el.lon : center?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;
    const tags = (el.tags ?? {}) as Tags;
    if (kind === 'health') {
      const called = (tags['name:en'] ?? tags.name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (called) {
        // About 300 m: the same name that close is the same place.
        if (taken.some((t) => t.name === called && Math.abs(t.lat - lat) < 0.0027 && Math.abs(t.lon - lon) < 0.003)) continue;
        taken.push({ name: called, lat, lon });
      }
    }
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties:
        kind === 'peak'
          ? { ...names(tags), ele: parseEle(tags.ele) }
          : { ...names(tags), type: healthType(tags) },
    });
  }
  return { type: 'FeatureCollection', features };
}

// "Hospital" in English, Nepali and romanised Nepali, and the teaching and specialist institutions that are
// hospitals without the word (B.P. Koirala Institute of Health Sciences, Gangalal National Heart Centre).
const SAYS_HOSPITAL = /hospital|a{1,2}spatal|nursing\s+home|medical\s+college|college\s+of\s+medical\s+sciences|(institute|academy)\s+of\s+(health|medical|child\s+health|neurolog\w*|psychiatry|oph?thalmology)|institute\s+and\s+allied\s+sciences|trauma\s+cent|heart\s+cent|cancer\s+cent|अस्पताल|हस्पिटल|हास्पिटल|हस्पताल/i;
const SAYS_SMALLER = /health\s*-?\s*post|sub\s*-?\s*health|clinic|medical\s+hall|pharmacy|dispensary|स्वास्थ्य\s*चौकी|क्लिनिक/i;

/**
 * Hospital, or clinic (which here also means health post, health centre
 * and anything else that treats people). OpenStreetMap's hospital tag is
 * used in Nepal for health posts, clinics and medical halls too: about a
 * third of the places tagged so are named as one of those, or have no name.
 * On this map a "hospital" is where someone may head in an emergency, so a
 * place is one only if it is tagged as a hospital AND its own name says so.
 * Everything else is a clinic: wrongly calling a hospital a clinic costs a
 * label; wrongly calling a health post a hospital could cost someone hours.
 */
export function healthType(tags: Record<string, string | undefined>): 'hospital' | 'clinic' {
  if ((tags.amenity ?? tags.healthcare) !== 'hospital') return 'clinic';
  const called = [tags.name, tags['name:en'], tags['name:ne']].filter(Boolean).join(' ');
  return SAYS_HOSPITAL.test(called) && !SAYS_SMALLER.test(called) ? 'hospital' : 'clinic';
}

/** What a traveller or a resident looks for on the way: where to refuel, get cash, buy medicine, find the police, catch a bus or a flight. */
export type EssentialType = 'fuel' | 'bank' | 'atm' | 'pharmacy' | 'police' | 'bus' | 'airport';

const AMENITY_TYPE: Record<string, EssentialType> = { fuel: 'fuel', bank: 'bank', atm: 'atm', pharmacy: 'pharmacy', police: 'police', bus_station: 'bus' };

/**
 * Amenity and aerodrome elements → points with a `type`. A bank with a
 * cash machine carries `atm: true`. Places tagged disused or abandoned are
 * left out, and so are "aerodromes" that are neither named as an airport
 * nor carry an airport code (OpenStreetMap has a few travel agents tagged
 * that way). An airport mapped twice (as a point and as its outline) is
 * kept once. "Run by" is kept only when it names someone: not "private"
 * or "government".
 */
export function overpassEssentialsToGeoJSON(json: unknown): FeatureCollection<Point> {
  const features: Feature<Point>[] = [];
  const airports: Array<{ name: string; lat: number; lon: number }> = [];
  for (const el of elementsOf(json)) {
    const center = el.center as { lat?: number; lon?: number } | undefined;
    const lat = typeof el.lat === 'number' ? el.lat : center?.lat;
    const lon = typeof el.lon === 'number' ? el.lon : center?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;
    const tags = (el.tags ?? {}) as Tags;
    if (tags.disused === 'yes' || tags.abandoned === 'yes') continue;
    const n = names(tags);
    let type: EssentialType | undefined = tags.amenity ? AMENITY_TYPE[tags.amenity] : undefined;
    if (!type && tags.aeroway === 'aerodrome') {
      const code = tags.iata || tags.icao;
      if (!code && !/air\s?(port|strip|field)|विमानस्थल/i.test(`${n.name ?? ''} ${n.name_ne ?? ''}`)) continue;
      type = 'airport';
      // The same airport again within about 5 km (its point and its outline): once is enough.
      const called = (n.name ?? n.name_ne ?? code ?? '').toLowerCase();
      if (airports.some((a) => a.name === called && Math.abs(a.lat - lat) < 0.05 && Math.abs(a.lon - lon) < 0.05)) continue;
      airports.push({ name: called, lat, lon });
    }
    if (!type) continue;
    const said = (tags.brand ?? tags.operator ?? '').trim().slice(0, 60);
    const operator = /^(private|public|government|govt\.?|community|ngo|yes|no|unknown)$/i.test(said) ? '' : said;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: {
        ...n, type,
        ...(type === 'bank' && tags.atm === 'yes' ? { atm: true } : {}),
        ...(operator && operator !== n.name ? { operator } : {}),
        ...(type === 'airport' && tags.iata ? { code: tags.iata.trim().slice(0, 4).toUpperCase() } : {}),
      },
    });
  }
  return { type: 'FeatureCollection', features };
}
