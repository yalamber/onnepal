import { describe, test, expect } from 'vitest';
import { encodePolyline, decodePolyline } from '@/lib/map/hash';
import { lineLengthMeters, type LngLat } from '@/lib/map/geo';
import {
  latestOnly, loadFailureNotice, reconcileWithSaved, routeSaveState, signInHref, tooLargeBody, MAX_BODY_BYTES,
  type SavedRouteSummary,
} from '@/lib/map/saved-routes';

const pts: LngLat[] = decodePolyline(encodePolyline([[85.3, 27.7], [85.4, 27.8], [85.5, 27.9]]));
const summary = (over: Partial<SavedRouteSummary> = {}): SavedRouteSummary => ({
  id: 'a', name: 'Langtang', pointCount: pts.length, lengthM: Math.round(lineLengthMeters(pts)), updatedAt: 1, ...over,
});

describe('routeSaveState (what a route row offers)', () => {
  test('signed-in and loaded: save, saved, or save changes', () => {
    expect(routeSaveState('ready', {})).toBe('save');
    expect(routeSaveState('ready', { savedId: 'a' })).toBe('saved');
    expect(routeSaveState('ready', { savedId: 'a', dirty: true })).toBe('changed');
  });
  test('while the list loads, and when it failed, the row says so instead of going blank', () => {
    expect(routeSaveState('loading', {})).toBe('loading');
    expect(routeSaveState('error', {})).toBe('unavailable');
  });
  test('signed out: nothing on the row (one sign-in line is shown elsewhere)', () => {
    expect(routeSaveState('signed-out', { savedId: 'a' })).toBe('hidden');
  });
});

describe('reconcileWithSaved', () => {
  test('a route whose saved copy is gone loses its link, so Save is offered again', () => {
    const tracks = [{ name: 'Old', points: [[80, 27], [80.5, 27.5]] as LngLat[], savedId: 'gone', dirty: false }];
    const out = reconcileWithSaved(tracks, [summary()]);
    expect(out[0].savedId).toBeUndefined();
    expect(out[0].dirty).toBeUndefined();
  });
  test('a route that came back from the link is linked to its saved copy and takes its name', () => {
    const out = reconcileWithSaved([{ name: 'Shared route 1', points: pts }], [summary()]);
    expect(out[0]).toMatchObject({ savedId: 'a', name: 'Langtang', dirty: false });
  });
  test('two identical lines do not both claim the same saved route', () => {
    const lines: Array<{ name: string; points: LngLat[]; savedId?: string }> = [{ name: 'x', points: pts }, { name: 'y', points: pts }];
    const out = reconcileWithSaved(lines, [summary()]);
    expect(out.filter((t) => t.savedId === 'a')).toHaveLength(1);
  });
  test('returns the same array when nothing changes (no needless re-render)', () => {
    const tracks = [{ name: 'Langtang', points: pts, savedId: 'a', dirty: true }];
    expect(reconcileWithSaved(tracks, [summary()])).toBe(tracks);
  });
});

describe('latestOnly', () => {
  test('only the most recently started request counts as current', () => {
    const l = latestOnly();
    const first = l.start();
    const second = l.start();
    expect(l.isCurrent(first)).toBe(false);
    expect(l.isCurrent(second)).toBe(true);
  });
});

describe('loadFailureNotice', () => {
  test('an expired session is not reported as a missing route', () => {
    expect(loadFailureNotice(401, 'gone', 'x')).toBe('Sign in again to open your saved routes.');
    expect(loadFailureNotice(404, 'gone', 'x')).toBe('gone');
    expect(loadFailureNotice(500, 'gone', 'Something went wrong. Try again.')).toBe('Something went wrong. Try again.');
  });
});

describe('signInHref', () => {
  test('returns to the same map view', () => {
    expect(signInHref('/map', '#map=7/28/84/0/0', null)).toBe(`/login?next=${encodeURIComponent('/map#map=7/28/84/0/0')}`);
  });
  test('keeps a saved route that is waiting to be opened', () => {
    expect(signInHref('/map', '#map=7/28/84/0/0', 'abc')).toBe(`/login?next=${encodeURIComponent('/map#map=7/28/84/0/0&r=abc')}`);
    expect(signInHref('/', '', 'abc')).toBe(`/login?next=${encodeURIComponent('/#r=abc')}`);
  });
});

describe('tooLargeBody', () => {
  test('rejects a declared body over the limit and lets ordinary ones through', () => {
    expect(tooLargeBody(String(MAX_BODY_BYTES + 1))).toBe(true);
    expect(tooLargeBody(String(MAX_BODY_BYTES))).toBe(false);
    expect(tooLargeBody('1200')).toBe(false);
    expect(tooLargeBody(null)).toBe(false);
    expect(tooLargeBody('not a number')).toBe(false);
  });
});
