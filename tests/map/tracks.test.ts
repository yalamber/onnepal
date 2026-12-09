import { describe, test, expect } from 'vitest';
import { DOMParser } from '@xmldom/xmldom';
import { parseTrackFile, toGPX, toKML, toGeoJSON, upsertTrack, type Track } from '@/lib/map/tracks';
import type { LngLat } from '@/lib/map/geo';

const parseXml = (t: string) => new DOMParser().parseFromString(t, 'text/xml') as unknown as Document;

const GPX = `<?xml version="1.0"?>
<gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">
  <trk><name>Poon Hill</name><trkseg>
    <trkpt lat="28.4" lon="83.69"><ele>2874</ele></trkpt>
    <trkpt lat="28.401" lon="83.691"/>
    <trkpt lat="28.402" lon="83.692"/>
  </trkseg></trk>
</gpx>`;

const KML = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>Ridge</name>
<LineString><coordinates>85.3,27.7,0 85.4,27.8,0</coordinates></LineString></Placemark></Document></kml>`;

describe('parseTrackFile', () => {
  test('GPX track', () => {
    const t = parseTrackFile('walk.gpx', GPX, parseXml);
    expect(t).toHaveLength(1);
    expect(t[0].name).toBe('Poon Hill');
    expect(t[0].points).toEqual([[83.69, 28.4], [83.691, 28.401], [83.692, 28.402]]);
    expect(t[0].id).toBeTruthy();
  });

  test('KML line', () => {
    const t = parseTrackFile('ridge.kml', KML, parseXml);
    expect(t.map((x) => [x.name, x.points])).toEqual([['Ridge', [[85.3, 27.7], [85.4, 27.8]]]]);
  });

  test('GeoJSON: each MultiLineString part is a track; points and polygons are ignored', () => {
    const gj = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { name: 'Loop' }, geometry: { type: 'MultiLineString', coordinates: [[[85, 27], [85.1, 27.1]], [[86, 28], [86.1, 28.1, 900]]] } },
        { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [85, 27] } },
      ],
    });
    const t = parseTrackFile('loop.geojson', gj, parseXml);
    expect(t.map((x) => x.name)).toEqual(['Loop', 'Loop #2']);
    expect(t[1].points).toEqual([[86, 28], [86.1, 28.1]]);
  });

  test('a big, unnamed, two-segment GPX keeps every point and is named after the file', () => {
    const seg = (off: number) =>
      `<trkseg>${Array.from({ length: 10_000 }, (_, i) => `<trkpt lat="${(28 + off + i * 1e-5).toFixed(5)}" lon="${(84 + i * 1e-5).toFixed(5)}"/>`).join('')}</trkseg>`;
    const big = `<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk>${seg(0)}${seg(0.5)}</trk></gpx>`;
    const t = parseTrackFile('my-trek.gpx', big, parseXml);
    expect(t.map((x) => x.name)).toEqual(['my-trek', 'my-trek #2']);
    expect(t.map((x) => x.points.length)).toEqual([10_000, 10_000]);
  });

  test('unusable input gives no tracks instead of throwing', () => {
    expect(parseTrackFile('x.gpx', 'not xml at all', parseXml)).toEqual([]);
    expect(parseTrackFile('x.geojson', '{broken', parseXml)).toEqual([]);
    expect(parseTrackFile('x.txt', 'hello', parseXml)).toEqual([]);
    expect(parseTrackFile('x.gpx', '<gpx><trk><trkseg><trkpt lat="28" lon="84"/></trkseg></trk></gpx>', parseXml)).toEqual([]); // one point isn't a line
  });
});

describe('export', () => {
  const tracks: Track[] = [
    { id: 'a', name: 'Tea & Momo <3', points: [[85.123456, 27.654321], [85.2, 27.7], [85.3, 27.8]] as LngLat[] },
    { id: 'b', name: 'Second', points: [[84, 28], [84.1, 28.1]] as LngLat[] },
  ];

  test('GPX round-trips points and names (with escaping)', () => {
    const xml = toGPX(tracks);
    expect(xml).toContain('Tea &amp; Momo &lt;3');
    const back = parseTrackFile('out.gpx', xml, parseXml);
    expect(back.map((t) => t.name)).toEqual(['Tea & Momo <3', 'Second']);
    expect(back.map((t) => t.points)).toEqual(tracks.map((t) => t.points));
  });

  test('KML round-trips points and names', () => {
    const back = parseTrackFile('out.kml', toKML(tracks), parseXml);
    expect(back.map((t) => t.name)).toEqual(['Tea & Momo <3', 'Second']);
    expect(back.map((t) => t.points)).toEqual(tracks.map((t) => t.points));
  });

  test('GeoJSON round-trips', () => {
    const back = parseTrackFile('out.geojson', toGeoJSON(tracks), parseXml);
    expect(back.map((t) => [t.name, t.points])).toEqual(tracks.map((t) => [t.name, t.points]));
  });
});

describe('upsertTrack (editing a route)', () => {
  const a: Track = { id: 'a', name: 'Route 1', points: [[85, 27], [85.1, 27.1]] };
  const b: Track = { id: 'b', name: 'Route 2', points: [[84, 28], [84.1, 28.1]] };
  test('finishing an edit replaces the route in place, keeping its position', () => {
    const edited: Track = { ...a, points: [[85, 27], [85.2, 27.2], [85.3, 27.3]] };
    expect(upsertTrack([a, b], edited)).toEqual([edited, b]);
  });
  test('a new route is appended', () => {
    expect(upsertTrack([a], b)).toEqual([a, b]);
  });
  test('does not mutate its input (cancelling an edit leaves the list untouched)', () => {
    const list = [a, b];
    upsertTrack(list, { ...a, name: 'x' });
    expect(list).toEqual([a, b]);
  });
});
