import { describe, test, expect } from 'vitest';
import { DOMParser } from '@xmldom/xmldom';
import type { LngLat } from '@/lib/map/geo';
import { parseTrackFile } from '@/lib/map/tracks';
import {
  MAX_PENDING_SUGGESTIONS, MIN_SHARED_TREK_M, cleanTrekName, cleanTrekNote, cleanTrekStats,
  cleanCreditName, sharedTrekFileRequest, sharedTrekGpx, sharedTrekKml, sharedTrekSlug, sharedTrekTitle,
} from '@/lib/treks/shared';
import { sharedTreksMissing } from '@/lib/db/queries/shared-treks';

const parseXml = (t: string) => new DOMParser().parseFromString(t, 'text/xml') as unknown as Document;

describe('what a member may send', () => {
  test('a name of 3 to 80 characters, tidied', () => {
    expect(cleanTrekName('  Pikey   Peak trek ')).toBe('Pikey Peak trek');
    expect(cleanTrekName('ab')).toBeNull();
    expect(cleanTrekName('x'.repeat(81))).toBeNull();
    expect(cleanTrekName(7)).toBeNull();
  });
  test('an optional note: one line, at most 240 characters', () => {
    expect(cleanTrekNote(undefined)).toBe('');
    expect(cleanTrekNote('  Starts at Dhap,\n ends at Phaplu. ')).toBe('Starts at Dhap, ends at Phaplu.');
    expect(cleanTrekNote('x'.repeat(241))).toBeNull();
    expect(cleanTrekNote(42)).toBeNull();
  });
  test('limits', () => {
    expect(MAX_PENDING_SUGGESTIONS).toBe(5);
    expect(MIN_SHARED_TREK_M).toBe(1000);
  });
});

describe('sharedTrekSlug', () => {
  test('readable, and unique through part of the id', () => {
    expect(sharedTrekSlug('Pikey Peak trek', '3f9a1c20-aaaa-bbbb-cccc-000000000000')).toBe('pikey-peak-trek-3f9a1c');
    expect(sharedTrekSlug('लाङटाङ', 'abcdef12-0000')).toBe('trek-abcdef');
    expect(sharedTrekSlug('x'.repeat(80), 'abcdef12-0000').length).toBeLessThanOrEqual(80);
  });
});

describe('cleanTrekStats (figures worked out in the reviewer’s browser)', () => {
  const good = { highM: 4065, lowM: 2100, climbM: 2300, descentM: 1900, profile: [[0, 2100], [5.2, 3000], [11, 4065]] };
  test('accepts plausible figures and rounds them', () => {
    expect(cleanTrekStats({ ...good, highM: 4065.4 })).toEqual(good);
  });
  test('rejects anything out of range, unordered or oversized, and returns null for nothing', () => {
    expect(cleanTrekStats(undefined)).toBeNull();
    expect(cleanTrekStats({ ...good, highM: 99999 })).toBeNull();
    expect(cleanTrekStats({ ...good, lowM: 5000 })).toBeNull(); // above the high point
    expect(cleanTrekStats({ ...good, profile: [[0, 2100], ['x', 3000]] })).toBeNull();
    expect(cleanTrekStats({ ...good, profile: Array.from({ length: 400 }, (_, i) => [i, 2000]) })).toBeNull();
    expect(cleanTrekStats({ ...good, profile: [[5, 2100], [1, 3000]] })).toBeNull(); // distance goes backwards
  });
});

describe('downloads of a shared trek', () => {
  const pts: LngLat[] = [[86.5, 27.4], [86.52, 27.42], [86.55, 27.45]];
  const trek = { slug: 'pikey-peak-trek-3f9a1c', name: 'Pikey & Peak <trek>', lengthKm: 5.6, by: 'Asha "R"' };
  test('GPX names the member, says it is unverified, and reads back', () => {
    const gpx = sharedTrekGpx(trek, pts);
    expect(gpx).toContain('Pikey &amp; Peak &lt;trek&gt;');
    expect(gpx).toContain('shared by Asha &quot;R&quot;');
    expect(gpx).toContain('not checked on the ground');
    expect(gpx).toContain('For planning. Do not rely on it for navigation.');
    expect(gpx).toContain('https://onnepal.com/treks/shared/pikey-peak-trek-3f9a1c');
    expect(gpx).toContain('CC BY 4.0');
    expect(parseTrackFile('x.gpx', gpx, parseXml)[0].points).toHaveLength(3);
  });
  test('KML likewise', () => {
    const kml = sharedTrekKml(trek, pts);
    expect(kml).toContain('not checked on the ground');
    expect(parseTrackFile('x.kml', kml, parseXml)[0].points).toHaveLength(3);
  });
  test('file addresses', () => {
    expect(sharedTrekFileRequest('/treks/shared/pikey-peak-trek-3f9a1c.gpx')).toEqual({ slug: 'pikey-peak-trek-3f9a1c', format: 'gpx' });
    expect(sharedTrekFileRequest('/treks/shared/pikey-peak-trek-3f9a1c.kml')?.format).toBe('kml');
    for (const bad of ['/treks/shared/a.txt', '/treks/shared/../x.gpx', '/treks/shared/A.gpx', '/treks/shared/a/b.gpx', '/treks/pikey.gpx', '/treks/shared/.gpx']) {
      expect(sharedTrekFileRequest(bad), bad).toBeNull();
    }
  });
});

describe('the credit name is fixed when the trek is sent', () => {
  test('tidied, never empty, never longer than 80 characters, no control characters', () => {
    expect(cleanCreditName('  Asha   Rai ')).toBe('Asha Rai');
    expect(cleanCreditName('Asha\u0000\u0007 Rai')).toBe('Asha Rai');
    expect(cleanCreditName('Asha\u202E Rai\u2066')).toBe('Asha Rai'); // direction marks would scramble the line it sits in
    expect(cleanCreditName('\u3164\u3164')).toBe('a member');
    expect(cleanCreditName('x'.repeat(200))).toHaveLength(80);
    expect(cleanCreditName('')).toBe('a member');
    expect(cleanCreditName(null)).toBe('a member');
  });
});

describe('sharedTrekTitle', () => {
  test('promises an elevation profile only when there is one', () => {
    expect(sharedTrekTitle('Pikey Peak', true)).toBe('Pikey Peak trek: map, elevation profile and GPX');
    expect(sharedTrekTitle('Pikey Peak', false)).toBe('Pikey Peak trek: map and GPX');
    expect(sharedTrekTitle('Dudh Kunda Trek', false)).toBe('Dudh Kunda Trek: map and GPX');
  });
});

describe('sharedTreksMissing', () => {
  test('recognises the table not being there yet, through a wrapping error too', () => {
    expect(sharedTreksMissing(new Error('D1_ERROR: no such table: trek_suggestions: SQLITE_ERROR'))).toBe(true);
    expect(sharedTreksMissing(new Error('Failed query', { cause: new Error('no such table: trek_suggestions') }))).toBe(true);
    expect(sharedTreksMissing(new Error('no such table: users'))).toBe(false);
    expect(sharedTreksMissing('no such table: trek_suggestions')).toBe(false);
  });
});
