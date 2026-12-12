import { describe, expect, test } from 'vitest';
import { QUAKE_FEED_PATH, quakeFeed, xmlEscape } from '@/lib/quake-feed';

const quake = (over: Record<string, unknown> = {}) => ({
  id: 'us6000uhff', mag: 4.3, place: '7 km WNW of Dhārchula, India', timeMs: Date.parse('2026-12-10T08:04:36Z'),
  depthKm: 19.657, lat: 29.8794, lon: 80.4532, url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us6000uhff', ...over,
});
const NOW = Date.parse('2026-12-12T09:00:00Z');

describe('the earthquake feed', () => {
  test('text is escaped for XML', () => {
    expect(xmlEscape('A & B <c> "d" \'e\'')).toBe('A &amp; B &lt;c&gt; &quot;d&quot; &apos;e&apos;');
    expect(xmlEscape('bad\u0000char\u000b')).toBe('badchar');
  });
  test('says what it is, whose the data is, and where the page is', () => {
    const xml = quakeFeed([quake()], NOW);
    expect(xml.startsWith('<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom" xmlns:georss="http://www.georss.org/georss">')).toBe(true);
    expect(xml).toContain('<title>Earthquakes in and around Nepal, magnitude 4 and above</title>');
    expect(xml).toContain(`<id>https://onnepal.com${QUAKE_FEED_PATH}</id>`);
    expect(xml).toContain(`<link rel="self" type="application/atom+xml" href="https://onnepal.com${QUAKE_FEED_PATH}"/>`);
    expect(xml).toContain('<link rel="alternate" type="text/html" href="https://onnepal.com/data/earthquakes"/>');
    expect(xml).toContain('<name>USGS Earthquake Hazards Program</name>');
    expect(xml).toContain('<rights>Public domain (US government work), from the USGS earthquake catalogue.</rights>');
    expect(xml.trimEnd().endsWith('</feed>')).toBe(true);
  });
  test('one entry an earthquake: magnitude, place, depth, Nepal time and position', () => {
    const xml = quakeFeed([quake()], NOW);
    expect(xml).toContain('<title>Magnitude 4.3: 7 km WNW of Dhārchula, India</title>');
    expect(xml).toContain('<id>tag:onnepal.com,2026:earthquake:us6000uhff</id>');
    expect(xml).toContain('<link rel="alternate" type="text/html" href="https://earthquake.usgs.gov/earthquakes/eventpage/us6000uhff"/>');
    expect(xml).toContain('<updated>2026-12-10T08:04:36Z</updated>');
    expect(xml).toContain('<published>2026-12-10T08:04:36Z</published>');
    expect(xml).toContain('<summary>Magnitude 4.3, about 20 km deep, on 10 December 2026 at 1:49 pm Nepal time (08:04 UTC). 29.879°N, 80.453°E.</summary>');
    expect(xml).toContain('<georss:point>29.8794 80.4532</georss:point>');
  });
  test('newest first, and the feed is as new as its newest earthquake', () => {
    const xml = quakeFeed([quake({ id: 'a', timeMs: Date.parse('2026-12-01T00:00:00Z') }), quake({ id: 'b', timeMs: Date.parse('2026-12-11T00:00:00Z') })], NOW);
    expect(xml.indexOf('earthquake:b')).toBeLessThan(xml.indexOf('earthquake:a'));
    expect(xml).toContain('<updated>2026-12-11T00:00:00Z</updated>\n  <author>');
  });
  test('no earthquakes: a valid, empty feed dated now', () => {
    const xml = quakeFeed([], NOW);
    expect(xml).not.toContain('<entry>');
    expect(xml).toContain('<updated>2026-12-12T09:00:00Z</updated>');
  });
  test('the link is built from the event\'s id, never taken from the answer', () => {
    const xml = quakeFeed([quake({ url: 'javascript:alert(1)' })], NOW);
    expect(xml).not.toContain('javascript:');
    expect(xml).toContain('href="https://earthquake.usgs.gov/earthquakes/eventpage/us6000uhff"');
    const odd = quakeFeed([quake({ id: 'x"/><script>' })], NOW);
    expect(odd).not.toContain('<script>');
    expect(odd).not.toContain('<entry>');
  });
  test('a place with characters XML reserves, a missing place, and no depth', () => {
    const xml = quakeFeed([quake({ place: 'Tom & Jerry <Valley>', depthKm: null }), quake({ id: 'p2', place: '' })], NOW);
    expect(xml).toContain('<title>Magnitude 4.3: Tom &amp; Jerry &lt;Valley&gt;</title>');
    expect(xml).toContain('<summary>Magnitude 4.3, on 10 December 2026');
    expect(xml).toContain('<title>Magnitude 4.3 earthquake</title>');
  });
  test('broken rows are left out, and at most fifty are listed', () => {
    const many = Array.from({ length: 60 }, (_, i) => quake({ id: `q${i}`, timeMs: NOW - i * 3_600_000 }));
    const xml = quakeFeed([...many, null, { id: 'bad' }, quake({ id: 'nan', mag: NaN })] as never, NOW);
    expect(xml.match(/<entry>/g)).toHaveLength(50);
    expect(xml).not.toContain('earthquake:bad');
    expect(xml).not.toContain('earthquake:nan');
  });
  test('southern and western positions are written with S and W', () => {
    expect(quakeFeed([quake({ lat: -1.5, lon: -2.25 })], NOW)).toContain('1.500°S, 2.250°W.');
  });
});
