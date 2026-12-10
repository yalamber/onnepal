/**
 * Tracks in and out of the map: GPX, KML and GeoJSON. Parsing never throws;
 * a file we can't read simply yields no tracks.
 */
import { gpx, kml } from '@tmcw/togeojson';
import type { LngLat } from './geo';

export interface Track {
  id: string;
  name: string;
  points: LngLat[];
  /** Id of this route in the member's account, once saved. */
  savedId?: string;
  /** Edited since it was last saved. */
  dirty?: boolean;
}

type Format = 'gpx' | 'kml' | 'geojson' | null;

function detectFormat(fileName: string, text: string): Format {
  const ext = fileName.toLowerCase().split('.').pop();
  if (ext === 'gpx') return 'gpx';
  if (ext === 'kml') return 'kml';
  if (ext === 'geojson' || ext === 'json') return 'geojson';
  const head = text.slice(0, 2000).toLowerCase();
  if (head.trimStart().startsWith('{')) return 'geojson';
  if (head.includes('<gpx')) return 'gpx';
  if (head.includes('<kml')) return 'kml';
  return null;
}

function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function toPoints(coords: unknown): LngLat[] {
  if (!Array.isArray(coords)) return [];
  const out: LngLat[] = [];
  for (const c of coords) {
    if (!Array.isArray(c)) continue;
    const lon = Number(c[0]);
    const lat = Number(c[1]);
    if (Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) out.push([lon, lat]);
  }
  return out;
}

/** Every line in a GeoJSON object, with the feature's name if it has one. */
function linesOf(geojson: unknown): Array<{ name: string | null; points: LngLat[] }> {
  const out: Array<{ name: string | null; points: LngLat[] }> = [];
  const visitGeometry = (g: unknown, name: string | null) => {
    const geom = g as { type?: string; coordinates?: unknown; geometries?: unknown[] } | null;
    if (!geom) return;
    if (geom.type === 'LineString') out.push({ name, points: toPoints(geom.coordinates) });
    else if (geom.type === 'MultiLineString' && Array.isArray(geom.coordinates)) {
      for (const part of geom.coordinates) out.push({ name, points: toPoints(part) });
    } else if (geom.type === 'GeometryCollection' && Array.isArray(geom.geometries)) {
      for (const sub of geom.geometries) visitGeometry(sub, name);
    }
  };
  const visit = (node: unknown) => {
    const n = node as { type?: string; features?: unknown[]; geometry?: unknown; properties?: Record<string, unknown> | null } | null;
    if (!n) return;
    if (n.type === 'FeatureCollection' && Array.isArray(n.features)) n.features.forEach(visit);
    else if (n.type === 'Feature') {
      const raw = n.properties?.name;
      visitGeometry(n.geometry, typeof raw === 'string' && raw.trim() ? raw.trim() : null);
    } else visitGeometry(n, null);
  };
  visit(geojson);
  return out.filter((l) => l.points.length >= 2);
}

function browserParseXml(text: string): Document {
  return new DOMParser().parseFromString(text, 'text/xml');
}

/**
 * Tracks from a GPX, KML or GeoJSON file. Each line (GPX segment or route,
 * KML LineString, GeoJSON line part) becomes one track; unnamed lines are
 * named after the file, and repeated names get " #2", " #3"…
 */
export function parseTrackFile(fileName: string, text: string, parseXml: (t: string) => Document = browserParseXml): Track[] {
  let lines: Array<{ name: string | null; points: LngLat[] }>;
  try {
    const format = detectFormat(fileName, text);
    if (format === 'geojson') lines = linesOf(JSON.parse(text));
    else if (format === 'gpx') lines = linesOf(gpx(parseXml(text)));
    else if (format === 'kml') lines = linesOf(kml(parseXml(text)));
    else return [];
  } catch {
    return [];
  }
  const base = fileName.replace(/\.[^.]+$/, '') || 'Track';
  const seen = new Map<string, number>();
  return lines.map((l) => {
    const name = l.name ?? base;
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return { id: newId(), name: n === 1 ? name : `${name} #${n}`, points: l.points };
  });
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n6 = (v: number) => String(Math.round(v * 1e6) / 1e6);

export function toGPX(tracks: Track[]): string {
  const body = tracks
    .map(
      (t) =>
        `  <trk><name>${esc(t.name)}</name><trkseg>\n${t.points
          .map(([lon, lat]) => `    <trkpt lat="${n6(lat)}" lon="${n6(lon)}"/>`)
          .join('\n')}\n  </trkseg></trk>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="OnNepal map (onnepal.com/map)" xmlns="http://www.topografix.com/GPX/1/1">\n${body}\n</gpx>\n`;
}

export function toKML(tracks: Track[]): string {
  const body = tracks
    .map(
      (t) =>
        `    <Placemark><name>${esc(t.name)}</name><LineString><tessellate>1</tessellate><coordinates>${t.points
          .map(([lon, lat]) => `${n6(lon)},${n6(lat)},0`)
          .join(' ')}</coordinates></LineString></Placemark>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n  <Document><name>OnNepal map</name>\n${body}\n  </Document>\n</kml>\n`;
}

export function toGeoJSON(tracks: Track[]): string {
  return JSON.stringify({
    type: 'FeatureCollection',
    features: tracks.map((t) => ({
      type: 'Feature',
      properties: { name: t.name },
      geometry: { type: 'LineString', coordinates: t.points.map(([lon, lat]) => [Number(n6(lon)), Number(n6(lat))]) },
    })),
  });
}

/** Replace the track with the same id (keeping its place), or append a new one. */
export function upsertTrack(tracks: Track[], track: Track): Track[] {
  return tracks.some((t) => t.id === track.id) ? tracks.map((t) => (t.id === track.id ? track : t)) : [...tracks, track];
}
