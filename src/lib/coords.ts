/**
 * "Coordinates to places" (/coordinates-to-places): a list of points (survey sites, schools, households)
 * read in the browser, each told its province, district and local level, its distance from the nearest
 * boundary, the nearest town we have a page for and, if asked, its height. Pure and tested; the page loads
 * the outlines (`public/map-assets/locallevels-all.json`) and runs these rules on the visitor's machine.
 *
 * The outlines are simplified to about 30 m, so a point nearer a boundary than `NEAR_BOUNDARY_M` is
 * flagged to be checked, never silently trusted. A point outside every outline is "outside Nepal" if it is
 * outside the country's box, and otherwise "on no local level" with the nearest one named and its distance.
 */
import { decodePolyline } from './map/hash';

export const NEAR_BOUNDARY_M = 150;

// ---- reading coordinates -----------------------------------------------------

/**
 * One coordinate as people write it: 27.7172, -27.7, 27.7172 N, 27°43'2"N, 27 43 02 N, 27°43.03'. A
 * hemisphere letter (N, S, E, W) gives the sign. Null for anything else.
 */
export function parseCoordinate(raw: string): number | null {
  const s = (raw ?? '').trim().toUpperCase().replace(/[′’']/g, "'").replace(/[″”"]|''/g, '"').replace(/º/g, '°');
  if (!s) return null;
  const hemi = /([NSEW])\s*$/.exec(s)?.[1] ?? /^([NSEW])/.exec(s)?.[1];
  const body = s.replace(/^[NSEW]\s*|\s*[NSEW]$/g, '').trim();
  const sign = (hemi === 'S' || hemi === 'W') ? -1 : 1;
  // A plain decimal; spaces mean degrees, minutes and seconds here, not thousands.
  const plain = /^[-+]?\d+(\.\d+)?$/.test(body) ? Number(body) : body.includes(',') && /^[-+]?\d+,\d+$/.test(body) ? Number(body.replace(',', '.')) : null;
  if (plain !== null) return hemi && plain < 0 ? null : sign * plain;
  const m = /^(-?\d+(?:\.\d+)?)\s*[°\s:]\s*(?:(\d+(?:\.\d+)?)\s*['\s:]?\s*(?:(\d+(?:\.\d+)?)\s*"?)?)?$/.exec(body);
  if (!m) return null;
  const deg = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const sec = m[3] ? Number(m[3]) : 0;
  if (min >= 60 || sec >= 60) return null;
  const v = Math.abs(deg) + min / 60 + sec / 3600;
  return (deg < 0 ? -1 : sign) * v;
}

/** Nepal's box with a margin: a point outside it is not in Nepal, whatever the outlines say. */
const BOX = { w: 79.9, s: 26.2, e: 88.3, n: 30.6 };
export const inNepalBox = (lon: number, lat: number) => lon >= BOX.w && lon <= BOX.e && lat >= BOX.s && lat <= BOX.n;

const LAT_HEAD = /^(lat|latitude|y|ycoord|y_coord|gps_lat|gpslatitude|अक्षांश|अक्षांस)$/i;
const LON_HEAD = /^(lon|lng|long|longitude|x|xcoord|x_coord|gps_lon|gps_lng|gpslongitude|देशान्तर|देशान्तार)$/i;
const PAIR_HEAD = /^(coordinates?|coords?|location|gps|latlon|latlng|lat_lon|lat_long|point)$/i;
const headKey = (s: string) => s.trim().toLowerCase().replace(/[\s.()°-]+/g, '');

export interface CoordColumns { lat: number; lon: number; pair?: undefined }
export interface PairColumn { pair: number; lat?: undefined; lon?: undefined }

/** "27.7172, 85.3240" or "27.7172 85.3240" in one cell: [lat, lon], or null. */
export function parsePair(raw: string): [number, number] | null {
  const parts = (raw ?? '').trim().split(/\s*[,;]\s*|\s+(?=[-\d])/).filter(Boolean);
  if (parts.length !== 2) return null;
  const a = parseCoordinate(parts[0]);
  const b = parseCoordinate(parts[1]);
  return a === null || b === null ? null : [a, b];
}

/** Which columns hold the latitude and longitude: by their headings, or else by which numbers look like Nepal's. */
export function guessCoordColumns(rows: string[][]): CoordColumns | PairColumn | null {
  const head = (rows[0] ?? []).map(headKey);
  let lat = head.findIndex((h) => LAT_HEAD.test(h));
  let lon = head.findIndex((h) => LON_HEAD.test(h));
  if (lat >= 0 && lon >= 0 && lat !== lon) return { lat, lon };
  // Headings that contain the word: _gps_latitude (KoBo, ODK), Lat (deg), LATITUDE_DD.
  lat = head.findIndex((h) => /lat|अक्षांश/.test(h) && !/plate|relat|latr/.test(h));
  lon = head.findIndex((h) => /lon|lng|long|देशान्तर/.test(h) && !/along|belong/.test(h));
  if (lat >= 0 && lon >= 0 && lat !== lon) return { lat, lon };
  const body = rows.slice(1);
  const width = Math.max(0, ...rows.map((r) => r.length));
  const share = (c: number, test: (v: number) => boolean) => body.filter((r) => { const v = parseCoordinate(r[c] ?? ''); return v !== null && test(v); }).length / Math.max(1, body.length);
  const pairCol = head.findIndex((h) => PAIR_HEAD.test(h));
  const pairShare = (c: number) => body.filter((r) => parsePair(r[c] ?? '') !== null).length / Math.max(1, body.length);
  if (pairCol >= 0 && pairShare(pairCol) >= 0.6) return { pair: pairCol };
  let latC = -1; let lonC = -1;
  // Whole numbers only (a ward, a code) are not coordinates.
  const decimals = (c: number) => body.some((r) => /\.\d/.test(r[c] ?? '') || /[°'"]/.test(r[c] ?? ''));
  for (let c = 0; c < width; c++) {
    if (!decimals(c)) continue;
    if (latC < 0 && share(c, (v) => v >= 26 && v <= 31) >= 0.6) latC = c;
    else if (lonC < 0 && share(c, (v) => v >= 79 && v <= 89) >= 0.6) lonC = c;
  }
  if (latC >= 0 && lonC >= 0) return { lat: latC, lon: lonC };
  for (let c = 0; c < width; c++) if (pairShare(c) >= 0.6) return { pair: c };
  return null;
}

export interface PointIn { line: number; lat: number; lon: number; swapped: boolean }
export interface ReadPoints {
  points: PointIn[];
  bad: Array<{ line: number; text: string }>;
  /** Most numbers are far beyond degrees: projected coordinates in metres (UTM, MUTM), not latitude and longitude. */
  metres: boolean;
}

/**
 * The points in a table. A row whose numbers are the right way round for Nepal only when swapped (latitude
 * 85, longitude 27) is swapped and marked, never silently.
 */
export function readPoints(rows: string[][], cols: CoordColumns | PairColumn): ReadPoints {
  const out: ReadPoints = { points: [], bad: [], metres: false };
  let big = 0;
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    let lat: number | null; let lon: number | null;
    if (cols.pair !== undefined) {
      const p = parsePair(r[cols.pair] ?? '');
      [lat, lon] = p ?? [null, null];
    } else {
      lat = parseCoordinate(r[cols.lat] ?? '');
      lon = parseCoordinate(r[cols.lon] ?? '');
    }
    if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      if ((lat !== null && Math.abs(lat) > 1000) || (lon !== null && Math.abs(lon) > 1000)) big++;
      if (r.some((c) => c.trim())) out.bad.push({ line, text: r.join(', ').slice(0, 80) });
      return;
    }
    const swapped = !inNepalBox(lon, lat) && inNepalBox(lat, lon);
    out.points.push(swapped ? { line, lat: lon, lon: lat, swapped } : { line, lat, lon, swapped });
  });
  out.metres = big > 0 && big >= out.bad.length / 2;
  return out;
}

// ---- finding the place -------------------------------------------------------

type Ring = Array<[number, number]>;
export interface LevelShape { name: string; type: string; district: string; province: string; polys: string[][] }
export interface LevelIndex { name: string; type: string; district: string; province: string; polys: Ring[][]; box: [number, number, number, number] }

/** Nepal's outline, decoded: rings tested even-odd. */
export function decodeNation(rings: string[]): Ring[] { return rings.map((r) => decodePolyline(r) as Ring); }

/** The outlines decoded, each with its box, ready to search. */
export function indexLevels(levels: LevelShape[]): LevelIndex[] {
  return levels.map((l) => {
    const polys = l.polys.map((rings) => rings.map((r) => decodePolyline(r) as Ring));
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (const p of polys) for (const [x, y] of p[0] ?? []) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
    return { name: l.name, type: l.type, district: l.district, province: l.province, polys, box: [w, s, e, n] };
  });
}

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Metres from a point to the nearest edge of some rings (flat-earth, fine at these distances). */
function edgeMetres(x: number, y: number, rings: Ring[]): number {
  const kx = 111_320 * Math.cos((y * Math.PI) / 180);
  const ky = 110_574;
  let best = Infinity;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const ax = (ring[j][0] - x) * kx, ay = (ring[j][1] - y) * ky;
      const bx = (ring[i][0] - x) * kx, by = (ring[i][1] - y) * ky;
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < best) best = d;
    }
  }
  return best;
}

export type Place =
  | { kind: 'in'; level: LevelIndex; edgeM: number }
  | { kind: 'between'; level: LevelIndex; edgeM: number }
  /** Inside Nepal's outline but in a sliver between two simplified local levels: the nearest is named, to check. */
  | { kind: 'gap'; level: LevelIndex; edgeM: number }
  /** Inside a local level's outline but in a hole the boundary data leaves (Lumbini's sacred garden). */
  | { kind: 'hole'; level: LevelIndex }
  | { kind: 'outside' };

/** The local level a point is in, and how far it is from that level's edge. */
export function locate(lon: number, lat: number, index: LevelIndex[], nation: Ring[] = []): Place {
  if (!inNepalBox(lon, lat)) return { kind: 'outside' };
  let holeOf: LevelIndex | null = null;
  for (const l of index) {
    const [w, s, e, n] = l.box;
    if (lon < w || lon > e || lat < s || lat > n) continue;
    for (const p of l.polys) {
      if (!inRing(lon, lat, p[0])) continue;
      if (!p.slice(1).some((h) => inRing(lon, lat, h))) return { kind: 'in', level: l, edgeM: Math.round(edgeMetres(lon, lat, p)) };
      holeOf = l;
    }
  }
  if (holeOf) return { kind: 'hole', level: holeOf };
  // In the box but on no outline: beyond the border (inside the box's corners), or in a sliver the
  // simplified outlines miss. Name the nearest local level and how far it is.
  let near: { level: LevelIndex; d: number } | null = null;
  for (const l of index) {
    const [w, s, e, n] = l.box;
    if (lon < w - 0.05 || lon > e + 0.05 || lat < s - 0.05 || lat > n + 0.05) continue;
    const d = edgeMetres(lon, lat, l.polys.flat());
    if (!near || d < near.d) near = { level: l, d };
  }
  const inside = nation.length > 0 && nation.filter((r) => inRing(lon, lat, r)).length % 2 === 1;
  if (inside && near) return { kind: 'gap', level: near.level, edgeM: Math.round(near.d) };
  if (nation.length > 0 && !inside) return near && near.d <= 2000 ? { kind: 'between', level: near.level, edgeM: Math.round(near.d) } : { kind: 'outside' };
  return near && near.d <= 2000 ? { kind: 'between', level: near.level, edgeM: Math.round(near.d) } : { kind: 'outside' };
}

/** Straight-line kilometres between two points. */
export function km(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const r = Math.PI / 180;
  const h = Math.sin(((bLat - aLat) * r) / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLon - aLon) * r) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export function nearestOf<T extends { lat: number; lon: number }>(lat: number, lon: number, list: T[]): { item: T; km: number } | null {
  let best: { item: T; km: number } | null = null;
  for (const t of list) { const d = km(lat, lon, t.lat, t.lon); if (!best || d < best.km) best = { item: t, km: d }; }
  return best;
}
