/**
 * Map state ⇄ URL hash, so a link reproduces the map:
 *   map=Z/LAT/LON/BEARING/PITCH&b=BASE&o=k1,k2&t=poly1,poly2&3d=1
 * Decoding never throws: anything invalid is ignored and the caller falls
 * back to its defaults for that field.
 */
import type { LngLat } from './geo';

export const BASE_KEYS = ['streets', 'terrain', 'satellite'] as const;
export type BaseKey = (typeof BASE_KEYS)[number];

export const OVERLAY_KEYS = [
  'provinces', 'districts', 'density', 'locallevels', 'elected', 'house', 'protected', 'treks', 'peaks', 'sights', 'health',
  'fuel', 'money', 'pharmacy', 'police', 'transport',
  'whatson', 'news', 'rain', 'quakes', 'bigquakes', 'fires', 'rivers', 'air', 'weather',
] as const;
export type OverlayKey = (typeof OVERLAY_KEYS)[number];

export interface MapState {
  zoom: number;
  lat: number;
  lon: number;
  bearing: number;
  pitch: number;
  base: BaseKey;
  overlays: OverlayKey[];
  tracks: LngLat[][];
  terrain3d: boolean;
}

export const DEFAULT_STATE: MapState = {
  zoom: 6.4, lat: 28.3, lon: 84.1, bearing: 0, pitch: 0,
  base: 'streets', overlays: ['provinces'], tracks: [], terrain3d: false,
};

/** All of Nepal (official outline), [[west, south], [east, north]]: the view when a link names none. */
export const NEPAL_BOUNDS: [[number, number], [number, number]] = [[80.0, 26.3], [88.25, 30.5]];

/** True when the decoded link (or saved state) says where to look. */
export function hasExplicitView(p: Partial<MapState>): boolean {
  return p.zoom != null && p.lat != null && p.lon != null;
}

/** Budget for all encoded tracks in one link; longer routes are exported as GPX instead. */
export const MAX_TRACK_CHARS = 1500;

// Polyline characters span ASCII 63–126, so ',' (44) is a safe separator
// between tracks ('~' is itself a polyline character).
const TRACK_SEP = ',';

/** Google encoded polyline. Points are [lon, lat]; the wire order is lat, lon. */
export function encodePolyline(pts: LngLat[], precision = 5): string {
  const f = 10 ** precision;
  let out = '';
  let prevLat = 0;
  let prevLon = 0;
  const enc = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    while (n >= 0x20) {
      out += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>>= 5;
    }
    out += String.fromCharCode(n + 63);
  };
  for (const [lon, lat] of pts) {
    const la = Math.round(lat * f);
    const lo = Math.round(lon * f);
    enc(la - prevLat);
    enc(lo - prevLon);
    prevLat = la;
    prevLon = lo;
  }
  return out;
}

export function decodePolyline(s: string, precision = 5): LngLat[] {
  const f = 10 ** precision;
  const out: LngLat[] = [];
  let i = 0;
  let lat = 0;
  let lon = 0;
  const next = (): number | null => {
    let result = 0;
    let shift = 0;
    for (;;) {
      if (i >= s.length) return null;
      const b = s.charCodeAt(i++) - 63;
      if (b < 0 || b > 63 || shift > 30) return null;
      result |= (b & 0x1f) << shift;
      shift += 5;
      if (b < 0x20) break;
    }
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < s.length) {
    const dLat = next();
    const dLon = dLat == null ? null : next();
    if (dLat == null || dLon == null) break;
    lat += dLat;
    lon += dLon;
    out.push([lon / f, lat / f]);
  }
  return out;
}

export function encodeState(s: MapState): { hash: string; tracksDropped: boolean } {
  const parts = [
    `map=${s.zoom.toFixed(2)}/${s.lat.toFixed(5)}/${s.lon.toFixed(5)}/${Math.round(s.bearing)}/${Math.round(s.pitch)}`,
    `b=${s.base}`,
    `o=${s.overlays.join(',')}`,
  ];
  let tracksDropped = false;
  const encoded: string[] = [];
  let used = 0;
  for (const t of s.tracks) {
    if (t.length < 2) continue;
    const e = encodePolyline(t);
    if (used + e.length > MAX_TRACK_CHARS) {
      tracksDropped = true;
      continue;
    }
    encoded.push(e);
    used += e.length;
  }
  if (encoded.length) parts.push(`t=${encoded.join(TRACK_SEP)}`);
  if (s.terrain3d) parts.push('3d=1');
  return { hash: parts.join('&'), tracksDropped };
}

function safeDecode(v: string): string | null {
  try {
    return decodeURIComponent(v);
  } catch {
    return null;
  }
}

const inRange = (n: number, lo: number, hi: number) => Number.isFinite(n) && n >= lo && n <= hi;

export function decodeState(hash: string): Partial<MapState> {
  const out: Partial<MapState> = {};
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  for (const part of raw.split('&')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq);
    const value = safeDecode(part.slice(eq + 1));
    if (value == null) continue;
    if (key === 'map') {
      const bits = value.split('/');
      if (bits.length !== 5 || bits.some((b) => b.trim() === '')) continue;
      const [zoom, lat, lon, bearing, pitch] = bits.map(Number);
      if (inRange(zoom, 0, 22) && inRange(lat, -85, 85) && inRange(lon, -180, 180) && inRange(bearing, -180, 180) && inRange(pitch, 0, 85)) {
        Object.assign(out, { zoom, lat, lon, bearing, pitch });
      }
    } else if (key === 'b') {
      if ((BASE_KEYS as readonly string[]).includes(value)) out.base = value as BaseKey;
    } else if (key === 'o') {
      const wanted = value.split(',');
      out.overlays = OVERLAY_KEYS.filter((k) => wanted.includes(k));
    } else if (key === 't') {
      if (value.length > MAX_TRACK_CHARS + 16) continue; // not one of ours
      const tracks = value
        .split(TRACK_SEP)
        .map((p) => decodePolyline(p).filter(([lo, la]) => inRange(la, -85, 85) && inRange(lo, -180, 180)))
        .filter((t) => t.length >= 2);
      if (tracks.length) out.tracks = tracks;
    } else if (key === '3d') {
      out.terrain3d = value === '1';
    }
  }
  return out;
}

/**
 * The id of a saved route to open (`#r=<id>`), or null. Read once on load;
 * it is not part of the map state and is never written back into the link.
 */
export function savedRouteIdFromHash(hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  for (const part of raw.split('&')) {
    if (!part.startsWith('r=')) continue;
    const id = part.slice(2);
    return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null;
  }
  return null;
}

/** The trek to show on the full map (`#trek=<slug>`), or null. Read once on load, like `r=`. */
export function trekSlugFromHash(hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  for (const part of raw.split('&')) {
    if (!part.startsWith('trek=')) continue;
    const slug = part.slice(5);
    return /^[a-z0-9-]{1,80}$/.test(slug) ? slug : null;
  }
  return null;
}
