import { describe, test, expect } from 'vitest';
import { DEFAULT_STATE, NEPAL_BOUNDS, hasExplicitView, encodePolyline, decodePolyline, encodeState, decodeState, type MapState, savedRouteIdFromHash, trekSlugFromHash } from '@/lib/map/hash';
import type { LngLat } from '@/lib/map/geo';

describe('polyline', () => {
  // Google's published reference vector; our points are [lon, lat].
  const pts: LngLat[] = [[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]];
  test('encodes the reference vector', () => {
    expect(encodePolyline(pts)).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  });
  test('decodes it back', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual(pts);
  });
  test('garbage decodes to whatever is valid, never throws', () => {
    expect(() => decodePolyline('\u0000\u0001zz')).not.toThrow();
    expect(decodePolyline('')).toEqual([]);
  });
});

describe('map state in the URL hash', () => {
  test('round-trips a full state', () => {
    const s: MapState = {
      ...DEFAULT_STATE,
      zoom: 11.25, lat: 27.71234, lon: 85.32456, bearing: -30, pitch: 45,
      base: 'terrain',
      overlays: ['provinces', 'quakes'],
      tracks: [[[85.3, 27.7], [85.4, 27.8]]],
      terrain3d: true,
    };
    const { hash, tracksDropped } = encodeState(s);
    expect(tracksDropped).toBe(false);
    expect(hash.startsWith('#')).toBe(false);
    expect(decodeState(hash)).toEqual(s);
    expect(decodeState(`#${hash}`)).toEqual(s);
  });

  test('the default state round-trips when merged over defaults (empty tracks and 3D-off are omitted)', () => {
    const hash = encodeState(DEFAULT_STATE).hash;
    expect(hash).not.toContain('t=');
    expect(hash).not.toContain('3d=');
    expect({ ...DEFAULT_STATE, ...decodeState(hash) }).toEqual(DEFAULT_STATE);
  });

  test('a link with only overlays (from the data pages) decodes to just that', () => {
    expect(decodeState('o=quakes')).toEqual({ overlays: ['quakes'] });
  });

  test('ignores invalid fields instead of failing', () => {
    expect(decodeState('map=abc/999/x/0/0&b=moon&o=quakes,evil')).toEqual({ overlays: ['quakes'] });
    expect(decodeState('map=8/95/84/0/0')).toEqual({}); // latitude out of range: whole view ignored
    expect(decodeState('')).toEqual({});
    expect(decodeState('%E0%A4%A&&&=')).toEqual({});
  });

  test('an over-long track is dropped from the link and reported', () => {
    const long: MapState = {
      ...DEFAULT_STATE,
      tracks: [Array.from({ length: 2000 }, (_, i) => [84 + i * 0.001, 28 + (i % 7) * 0.01] as LngLat)],
    };
    const r = encodeState(long);
    expect(r.tracksDropped).toBe(true);
    expect(r.hash).not.toContain('t=');
  });

  test('keeps the tracks that fit when a later one does not', () => {
    const short: LngLat[] = [[85.3, 27.7], [85.4, 27.8]];
    const long = Array.from({ length: 2000 }, (_, i) => [84 + i * 0.001, 28 + (i % 7) * 0.01] as LngLat);
    const r = encodeState({ ...DEFAULT_STATE, tracks: [short, long] });
    expect(r.tracksDropped).toBe(true);
    expect(decodeState(r.hash).tracks).toEqual([short]);
  });

  test('a hostile 50 KB track parameter is ignored', () => {
    expect(decodeState(`t=${'_p~iF~ps|U'.repeat(5000)}`)).toEqual({});
  });
});

describe('starting view', () => {
  test('a link that only names layers has no view: the map fits all of Nepal instead', () => {
    expect(hasExplicitView(decodeState('o=provinces,quakes'))).toBe(false);
    expect(hasExplicitView(decodeState(''))).toBe(false);
    expect(hasExplicitView(decodeState('map=8/95/84/0/0'))).toBe(false);
  });
  test('a link with a view keeps it', () => {
    expect(hasExplicitView(decodeState('map=9.5/28.2/83.9/0/45&o=treks'))).toBe(true);
  });
  test('the fit covers the whole country, far west to far east', () => {
    const [[w, s2], [e, n]] = NEPAL_BOUNDS;
    expect(w).toBeLessThanOrEqual(80.06); expect(e).toBeGreaterThanOrEqual(88.2);
    expect(s2).toBeLessThanOrEqual(26.35); expect(n).toBeGreaterThanOrEqual(30.47);
  });
});

describe('savedRouteIdFromHash', () => {
  test('reads the id of a saved route to open', () => {
    expect(savedRouteIdFromHash('#map=7/28/84&r=abc_123')).toBe('abc_123');
    expect(savedRouteIdFromHash('#r=00854fcb-ab43-4a76-8988-7b849c0eb591')).toBe('00854fcb-ab43-4a76-8988-7b849c0eb591');
  });
  test('ignores a missing, empty, malformed or overlong id', () => {
    expect(savedRouteIdFromHash('#map=7/28/84')).toBeNull();
    expect(savedRouteIdFromHash('#r=')).toBeNull();
    expect(savedRouteIdFromHash('#r=a b')).toBeNull();
    expect(savedRouteIdFromHash('#r=../x')).toBeNull();
    expect(savedRouteIdFromHash('#r=' + 'x'.repeat(65))).toBeNull();
  });
});

describe('trekSlugFromHash', () => {
  test('reads the trek to show', () => {
    expect(trekSlugFromHash('#trek=manaslu-circuit')).toBe('manaslu-circuit');
    expect(trekSlugFromHash('#map=7/28/84/0/0&trek=everest-base-camp-trek')).toBe('everest-base-camp-trek');
  });
  test('ignores a missing, malformed or overlong slug', () => {
    for (const bad of ['#map=7/28/84', '#trek=', '#trek=A', '#trek=a b', '#trek=../x', '#trek=' + 'a'.repeat(81)]) expect(trekSlugFromHash(bad), bad).toBeNull();
  });
});
