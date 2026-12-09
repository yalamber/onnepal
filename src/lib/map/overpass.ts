/**
 * Overpass API JSON → GeoJSON for the map's OSM-derived overlays (trekking
 * routes, peaks, health facilities). Used by scripts/map/fetch-overlays.ts.
 * Data © OpenStreetMap contributors, ODbL.
 */
import type { Feature, FeatureCollection, MultiLineString, Point } from 'geojson';
import { lineLengthMeters, type LngLat } from './geo';

type Tags = Record<string, string | undefined>;

const DEVANAGARI = /[ऀ-ॿ]/;

function names(tags: Tags): { name: string | null; name_ne: string | null } {
  const name = tags['name:en'] ?? tags.name ?? null;
  const ne = tags['name:ne'] ?? (tags.name && DEVANAGARI.test(tags.name) ? tags.name : null);
  return { name: name?.trim() || null, name_ne: ne?.trim() || null };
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
  for (const el of elementsOf(json)) {
    // `out center` gives ways/relations a centre point.
    const center = el.center as { lat?: number; lon?: number } | undefined;
    const lat = typeof el.lat === 'number' ? el.lat : center?.lat;
    const lon = typeof el.lon === 'number' ? el.lon : center?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;
    const tags = (el.tags ?? {}) as Tags;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties:
        kind === 'peak'
          ? { ...names(tags), ele: parseEle(tags.ele) }
          : { ...names(tags), type: tags.amenity ?? tags.healthcare ?? null },
    });
  }
  return { type: 'FeatureCollection', features };
}
