/** Geo maths for the map tools. Pure functions; coordinates are [lon, lat]. */

export type LngLat = [number, number];

const R = 6371008.8; // mean Earth radius, metres
const rad = (d: number) => (d * Math.PI) / 180;

export function haversineMeters(a: LngLat, b: LngLat): number {
  const p1 = rad(a[1]);
  const p2 = rad(b[1]);
  const dp = p2 - p1;
  const dl = rad(b[0] - a[0]);
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function lineLengthMeters(pts: LngLat[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += haversineMeters(pts[i - 1], pts[i]);
  return total;
}

/** Spherical polygon area; the ring may be open or closed, either winding. */
export function polygonAreaSqMeters(ring: LngLat[]): number {
  const n = ring.length;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const [l1, p1] = ring[i];
    const [l2, p2] = ring[(i + 1) % n];
    sum += rad(l2 - l1) * (2 + Math.sin(rad(p1)) + Math.sin(rad(p2)));
  }
  return Math.abs((sum * R * R) / 2);
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`;
  if (m < 100_000) return `${(m / 1000).toFixed(1)} km`;
  return `${Math.round(m / 1000).toLocaleString('en-US')} km`;
}

export function formatArea(m2: number): string {
  if (m2 < 10_000) return `${Math.round(m2).toLocaleString('en-US')} m²`;
  if (m2 < 1_000_000) return `${(m2 / 10_000).toFixed(1)} ha`;
  if (m2 < 100_000_000) return `${(m2 / 1_000_000).toFixed(1)} km²`;
  return `${Math.round(m2 / 1_000_000).toLocaleString('en-US')} km²`;
}

function dms(value: number, pos: string, neg: string): string {
  const total = Math.round(Math.abs(value) * 3600); // whole seconds, so 59.99″ carries
  const d = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d}°${pad(m)}′${pad(s)}″${value >= 0 ? pos : neg}`;
}

export function toDMS(lat: number, lon: number): string {
  return `${dms(lat, 'N', 'S')} ${dms(lon, 'E', 'W')}`;
}

export interface UTM {
  zone: number;
  hemisphere: 'N' | 'S';
  easting: number;
  northing: number;
}

/** WGS84 → UTM (USGS series; sub-metre inside a zone). Nepal is 44N / 45N. */
export function toUTM(lat: number, lon: number): UTM {
  const a = 6378137;
  const f = 1 / 298.257223563;
  const k0 = 0.9996;
  const e2 = f * (2 - f);
  const ep2 = e2 / (1 - e2);
  const zone = Math.min(60, Math.floor((lon + 180) / 6) + 1);
  const lon0 = rad((zone - 1) * 6 - 180 + 3);
  const phi = rad(lat);
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
  const T = Math.tan(phi) ** 2;
  const C = ep2 * Math.cos(phi) ** 2;
  const A = Math.cos(phi) * (rad(lon) - lon0);
  const e4 = e2 * e2;
  const e6 = e4 * e2;
  const M =
    a *
    ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * phi -
      ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * phi) +
      ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * phi) -
      ((35 * e6) / 3072) * Math.sin(6 * phi));
  const easting =
    k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5) / 120) + 500_000;
  let northing =
    k0 *
    (M +
      N *
        Math.tan(phi) *
        ((A * A) / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6) / 720));
  if (lat < 0) northing += 10_000_000;
  return { zone, hemisphere: lat >= 0 ? 'N' : 'S', easting, northing };
}

/** Index of the screen point closest to `at` (-1 if there are none). */
export function nearestIndex(points: Array<{ x: number; y: number }>, at: { x: number; y: number }): number {
  let best = -1;
  let bestD = Infinity;
  points.forEach((p, i) => {
    const d = (p.x - at.x) ** 2 + (p.y - at.y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}
