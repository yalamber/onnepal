import { describe, test, expect } from 'vitest';
import { DOMParser } from '@xmldom/xmldom';
import type { LngLat } from '@/lib/map/geo';
import { parseTrackFile } from '@/lib/map/tracks';
import { trekFileRequest, trekGpx, trekKml } from '@/lib/treks/files';
import type { TrekEntry } from '@/lib/treks/types';

const parseXml = (t: string) => new DOMParser().parseFromString(t, 'text/xml') as unknown as Document;
const trek = (over: Partial<TrekEntry> = {}): TrekEntry => ({
  slug: 'test-trek', osmId: 42, name: 'Test Trek', lengthKm: 12.3, sections: 2, longestKm: 8, completeness: 'sections',
  highM: 3000, lowM: 1000, climbM: 2100, descentM: 100, districts: ['Kaski'], provinces: ['Gandaki'], protectedAreas: [],
  start: null, end: null, bbox: [83.9, 28.2, 84, 28.3], mid: [83.95, 28.25], profile: [], ...over,
});
const sections: LngLat[][] = [
  [[83.9, 28.2], [83.92, 28.22], [83.95, 28.25]],
  [[83.97, 28.27], [84, 28.3]],
];

describe('trekGpx', () => {
  const gpx = trekGpx(trek(), sections);
  test('one track with a segment per section, which the site itself can read back', () => {
    expect(gpx.match(/<trk>/g)).toHaveLength(1);
    expect(gpx.match(/<trkseg>/g)).toHaveLength(2);
    const back = parseTrackFile('test-trek.gpx', gpx, parseXml);
    expect(back.map((t) => t.points.length)).toEqual([3, 2]);
    expect(back[0].points[0]).toEqual([83.9, 28.2]);
  });
  test('carries the name, the page link, the credit and the planning warning', () => {
    expect(gpx).toContain('<name>Test Trek</name>');
    expect(gpx).toContain('https://onnepal.com/treks/test-trek');
    expect(gpx).toContain('OpenStreetMap contributors');
    expect(gpx).toContain('ODbL');
    expect(gpx).toContain('For planning. Do not rely on it for navigation.');
  });
  test('a name with XML characters or Devanagari still gives a well-formed file', () => {
    const odd = trekGpx(trek({ name: 'A & B <c> "d" लाङटाङ' }), sections);
    expect(odd).toContain('A &amp; B &lt;c&gt;');
    expect(parseTrackFile('x.gpx', odd, parseXml)).toHaveLength(2);
  });
});

describe('a traced trek as a file', () => {
  test('says the line was traced by OnNepal, not that it is an OpenStreetMap route', () => {
    const gpx = trekGpx(trek({ sections: 1, traced: { via: ['A', 'B'], on: '2026-12-10', roads: false } }), [sections[0]]);
    expect(gpx).toContain('traced by OnNepal along paths mapped in OpenStreetMap');
    expect(gpx).not.toContain('as mapped in OpenStreetMap.');
    expect(gpx).toContain('For planning. Do not rely on it for navigation.');
  });
});

describe('trekKml', () => {
  const kml = trekKml(trek(), sections);
  test('one placemark holding every section, readable back', () => {
    expect(kml.match(/<Placemark>/g)).toHaveLength(1);
    expect(kml.match(/<LineString>/g)).toHaveLength(2);
    expect(parseTrackFile('test-trek.kml', kml, parseXml).map((t) => t.points.length)).toEqual([3, 2]);
  });
  test('carries the credit and the planning warning', () => {
    expect(kml).toContain('OpenStreetMap contributors');
    expect(kml).toContain('For planning. Do not rely on it for navigation.');
  });
});

describe('trekFileRequest', () => {
  test('recognises a trek file address', () => {
    expect(trekFileRequest('/treks/manaslu-circuit.gpx')).toEqual({ slug: 'manaslu-circuit', format: 'gpx' });
    expect(trekFileRequest('/treks/kanchendjunga-1-suketar-base-camp.kml')).toEqual({ slug: 'kanchendjunga-1-suketar-base-camp', format: 'kml' });
  });
  test('refuses anything else', () => {
    for (const bad of ['/treks/a.gpx.gpx', '/treks/../x.gpx', '/treks/A.gpx', '/treks/a.txt', '/treks/a/b.gpx', '/treks/.gpx', '/treks/manaslu-circuit', '/trek/a.gpx', `/treks/${'a'.repeat(81)}.gpx`, '/treks/a%2Fb.gpx']) {
      expect(trekFileRequest(bad), bad).toBeNull();
    }
  });
});
