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

/** Remove points that lie within `toleranceDeg` of the line through their neighbours (Douglas–Peucker). */
export function simplifyLine(points: LngLat[], toleranceDeg: number): LngLat[] {
  return points.length <= 2 ? points : douglasPeucker(points, toleranceDeg);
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

/** Where the member's list of saved routes stands in the browser. */
export type SavedRoutesStatus = 'signed-out' | 'loading' | 'ready' | 'error';

/**
 * What a route row on the map offers. The row never goes blank for a
 * signed-in member: while the list loads or after it failed, it says so.
 */
export function routeSaveState(
  status: SavedRoutesStatus,
  track: { savedId?: string; dirty?: boolean },
): 'hidden' | 'loading' | 'unavailable' | 'save' | 'saved' | 'changed' {
  if (status === 'signed-out') return 'hidden';
  if (status === 'loading') return 'loading';
  if (status === 'error') return 'unavailable';
  if (!track.savedId) return 'save';
  return track.dirty ? 'changed' : 'saved';
}

/**
 * Bring the routes on the map in line with the member's saved list:
 * a route whose saved copy no longer exists loses its link (so Save is
 * offered again), and a route that came back from the link without its
 * account id is linked to the saved route it matches. Returns the same
 * array when nothing changes.
 */
export function reconcileWithSaved<T extends { name: string; points: LngLat[]; savedId?: string; dirty?: boolean }>(
  tracks: T[],
  routes: SavedRouteSummary[],
): T[] {
  const known = new Set(routes.map((r) => r.id));
  const taken = new Set(tracks.map((t) => t.savedId).filter((id): id is string => !!id && known.has(id)));
  let changed = false;
  const next = tracks.map((t) => {
    if (t.savedId) {
      if (known.has(t.savedId)) return t;
      changed = true;
      return { ...t, savedId: undefined, dirty: undefined };
    }
    const hit = matchSavedRoute(t.points, routes, taken);
    if (!hit) return t;
    taken.add(hit.id);
    changed = true;
    return { ...t, savedId: hit.id, name: hit.name, dirty: false };
  });
  return changed ? next : tracks;
}

/**
 * Tells a slow response from the newest one: `start()` before a request,
 * `isCurrent(token)` when it lands. A list that arrives late must not
 * overwrite a newer one.
 */
export function latestOnly() {
  let latest = 0;
  return {
    start: () => ++latest,
    isCurrent: (token: number) => token === latest,
  };
}

/** What to tell the member when a saved route could not be opened. */
export function loadFailureNotice(status: number, missing: string, error: string): string {
  if (status === 401) return 'Sign in again to open your saved routes.';
  if (status === 404) return missing;
  return error;
}

/**
 * The sign-in link from the map: comes back to the same view, and keeps a
 * saved route (`r=<id>`) that is still waiting to be opened.
 */
export function signInHref(pathname: string, hash: string, pendingSavedId: string | null): string {
  let back = pathname + hash;
  if (pendingSavedId) back += `${hash.length > 1 ? '&' : '#'}r=${pendingSavedId}`;
  return `/login?next=${encodeURIComponent(back)}`;
}

/** Largest request body the saved-routes API reads (a full route is under 200 KB). */
export const MAX_BODY_BYTES = 300_000;

/** True when the request declares a body larger than the API will read. */
export function tooLargeBody(contentLength: string | null): boolean {
  const n = Number(contentLength);
  return contentLength != null && Number.isFinite(n) && n > MAX_BODY_BYTES;
}
