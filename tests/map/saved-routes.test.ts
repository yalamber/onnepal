import { describe, test, expect } from 'vitest';
import { encodePolyline } from '@/lib/map/hash';
import type { LngLat } from '@/lib/map/geo';
import { cleanRouteName, matchSavedRoute, parseRouteGeometry, simplifyLine, simplifyToCap, type SavedRouteSummary } from '@/lib/map/saved-routes';
import { decodePolyline } from '@/lib/map/hash';
import { lineLengthMeters } from '@/lib/map/geo';

describe('cleanRouteName', () => {
  test('trims and collapses whitespace', () => expect(cleanRouteName('  Annapurna   circuit \n')).toBe('Annapurna circuit'));
  test('rejects empty, non-strings and over 80 characters', () => {
    expect(cleanRouteName('   ')).toBeNull();
    expect(cleanRouteName(42)).toBeNull();
    expect(cleanRouteName('x'.repeat(81))).toBeNull();
    expect(cleanRouteName('x'.repeat(80))).toHaveLength(80);
  });
  test('drops control characters', () => expect(cleanRouteName('Lang\u0000tang')).toBe('Langtang'));
});

describe('parseRouteGeometry', () => {
  const line: LngLat[] = [[85.3, 27.7], [85.4, 27.8], [85.5, 27.9]];
  test('round-trips an encoded line and measures it', () => {
    const r = parseRouteGeometry(encodePolyline(line));
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.points).toHaveLength(3); expect(r.lengthM).toBeGreaterThan(20_000); }
  });
  test('rejects non-strings, one point, too many points, junk and oversize input without throwing', () => {
    expect(parseRouteGeometry(null).ok).toBe(false);
    expect(parseRouteGeometry(encodePolyline([[85, 27]])).ok).toBe(false);
    expect(parseRouteGeometry(encodePolyline(Array.from({ length: 10_001 }, (_, i) => [85 + i * 1e-5, 27] as LngLat))).ok).toBe(false);
    expect(parseRouteGeometry('\u0001\u0002 not a polyline').ok).toBe(false);
    expect(parseRouteGeometry('?'.repeat(200_001)).ok).toBe(false);
  });
  test('rejects a valid line with junk appended', () => {
    expect(parseRouteGeometry(encodePolyline(line) + ' <script>').ok).toBe(false);
  });
  test('rejects points that are not on Earth', () => {
    expect(parseRouteGeometry(encodePolyline([[85, 27], [85, 500]])).ok).toBe(false);
  });
});

describe('simplifyToCap', () => {
  test('leaves a short line alone', () => {
    const r = simplifyToCap([[85, 27], [85.1, 27.1]]);
    expect(r).toEqual({ points: [[85, 27], [85.1, 27.1]], simplified: false });
  });
  test('brings a long recording under the cap, keeping both ends', () => {
    const long = Array.from({ length: 50_000 }, (_, i) => [85 + i * 1e-5, 27 + Math.sin(i / 40) * 1e-4] as LngLat);
    const r = simplifyToCap(long, 1000);
    expect(r.simplified).toBe(true);
    expect(r.points.length).toBeLessThanOrEqual(1000);
    expect(r.points.length).toBeGreaterThan(10);
    expect(r.points[0]).toEqual(long[0]);
    expect(r.points.at(-1)).toEqual(long.at(-1));
  });
  test('a straight line of many points collapses without blowing the stack', () => {
    const straight = Array.from({ length: 200_000 }, (_, i) => [85 + i * 1e-6, 27] as LngLat);
    expect(simplifyToCap(straight, 100).points.length).toBeLessThanOrEqual(100);
  });
});

describe('matchSavedRoute', () => {
  // What a route looks like after a reload: decoded from the link.
  const onMap = decodePolyline(encodePolyline([[85.3, 27.7], [85.4, 27.8], [85.5, 27.9]]));
  const saved = (over: Partial<SavedRouteSummary> = {}): SavedRouteSummary => ({
    id: 'a', name: 'Langtang', pointCount: onMap.length, lengthM: Math.round(lineLengthMeters(onMap)), updatedAt: 1, ...over,
  });
  test('recognises a route on the map as one already saved', () => {
    expect(matchSavedRoute(onMap, [saved({ id: 'other', lengthM: 5 }), saved()], new Set())?.id).toBe('a');
  });
  test('does not match a different line, or a saved route already linked to another track', () => {
    expect(matchSavedRoute(onMap, [saved({ pointCount: 4 })], new Set())).toBeNull();
    expect(matchSavedRoute(onMap, [saved({ lengthM: saved().lengthM + 3 })], new Set())).toBeNull();
    expect(matchSavedRoute(onMap, [saved()], new Set(['a']))).toBeNull();
  });
});

describe('simplifyLine', () => {
  test('drops points that lie within the tolerance of the line through their neighbours, and keeps corners and both ends', () => {
    const wobble: LngLat[] = [[85, 27], [85.001, 27.00001], [85.002, 27], [85.003, 27.00001], [85.004, 27], [85.004, 27.01]];
    const out = simplifyLine(wobble, 5e-5);
    expect(out).toEqual([[85, 27], [85.004, 27], [85.004, 27.01]]);
  });
  test('a two-point line is returned as it is', () => {
    expect(simplifyLine([[85, 27], [85.1, 27.1]], 1e-4)).toEqual([[85, 27], [85.1, 27.1]]);
  });
});
