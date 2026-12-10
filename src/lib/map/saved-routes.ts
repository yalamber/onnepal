/**
 * Rules for routes a member saves to their account. Shared by the browser
 * (before sending) and the server (before storing), so both agree on what a
 * valid route is.
 */
import { decodePolyline, encodePolyline } from './hash';
import { lineLengthMeters, type LngLat } from './geo';

export const MAX_SAVED_ROUTES = 50;
export const MAX_ROUTE_POINTS = 10_000;
export const MAX_ROUTE_NAME = 80;
export const MAX_GEOMETRY_CHARS = 200_000;

/** What the list of saved routes carries; times are epoch seconds. */
export interface SavedRouteSummary {
  id: string;
  name: string;
  lengthM: number;
  pointCount: number;
  updatedAt: number;
}

/** A tidy route name, or null when there is nothing usable (or it is too long). */
export function cleanRouteName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  return name.length >= 1 && name.length <= MAX_ROUTE_NAME ? name : null;
}

export type ParsedGeometry =
  | { ok: true; points: LngLat[]; lengthM: number }
  | { ok: false; error: string };

/** Decode and check a route's encoded polyline. Never throws. */
export function parseRouteGeometry(encoded: unknown): ParsedGeometry {
  if (typeof encoded !== 'string' || encoded.length === 0) return { ok: false, error: 'The route is missing.' };
  if (encoded.length > MAX_GEOMETRY_CHARS) return { ok: false, error: 'The route is too long to save.' };
  let points: LngLat[];
  try {
    points = decodePolyline(encoded);
    // The decoder stops quietly at the first bad character: only accept
    // text that is exactly what encoding those points produces.
    if (encodePolyline(points) !== encoded) return { ok: false, error: 'The route could not be read.' };
  } catch {
    return { ok: false, error: 'The route could not be read.' };
  }
  if (points.length < 2) return { ok: false, error: 'A route needs at least two points.' };
  if (points.length > MAX_ROUTE_POINTS) return { ok: false, error: 'The route has too many points to save.' };
  for (const [lon, lat] of points) {
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return { ok: false, error: 'The route has a point that is not on the map.' };
    }
  }
  return { ok: true, points, lengthM: Math.round(lineLengthMeters(points)) };
}

/** Squared distance from p to the segment a–b, in degrees². */
function segDist2(p: LngLat, a: LngLat, b: LngLat): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  const x = a[0] + t * dx - p[0];
  const y = a[1] + t * dy - p[1];
  return x * x + y * y;
}

/** Douglas–Peucker with an explicit stack, so long recordings cannot overflow it. */
function douglasPeucker(points: LngLat[], tolerance: number): LngLat[] {
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  const tol2 = tolerance * tolerance;
  while (stack.length) {
    const [first, last] = stack.pop() as [number, number];
    let worst = -1;
    let worstD = tol2;
    for (let i = first + 1; i < last; i++) {
      const d = segDist2(points[i], points[first], points[last]);
      if (d > worstD) { worstD = d; worst = i; }
    }
    if (worst !== -1) {
      keep[worst] = 1;
      if (worst - first > 1) stack.push([first, worst]);
      if (last - worst > 1) stack.push([worst, last]);
    }
  }
  return points.filter((_, i) => keep[i] === 1);
}

/**
 * Thin a route until it has at most `cap` points, keeping its shape and both
 * ends. Starts at about a metre of tolerance and doubles until it fits.
 */
export function simplifyToCap(points: LngLat[], cap = MAX_ROUTE_POINTS): { points: LngLat[]; simplified: boolean } {
  if (points.length <= cap) return { points, simplified: false };
  let tolerance = 1e-5;
  for (let i = 0; i < 40; i++) {
    const out = douglasPeucker(points, tolerance);
    if (out.length <= cap) return { points: out, simplified: true };
    tolerance *= 2;
  }
  return { points: [points[0], points[points.length - 1]], simplified: true };
}

/**
 * The saved route a line on the map most likely is: same number of points
 * and same length to the metre. Used after a reload, when routes come back
 * from the link without their account id. `taken` holds ids already linked
 * to another line.
 */
export function matchSavedRoute(points: LngLat[], routes: SavedRouteSummary[], taken: Set<string>): SavedRouteSummary | null {
  if (points.length < 2) return null;
  const lengthM = Math.round(lineLengthMeters(points));
  return routes.find((r) => !taken.has(r.id) && r.pointCount === points.length && r.lengthM === lengthM) ?? null;
}
