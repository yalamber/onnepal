import { describe, expect, test } from 'vitest';
import { GORKHA_BUILT, GORKHA_MAIN, GORKHA_NOTE, GORKHA_QUAKES, byMagnitude, byMonth, gorkhaUrl, largestAfter, nepalTime, parseGorkha, within, type GorkhaQuake } from '@/lib/gorkha';

const feature = (over: Record<string, unknown> = {}, props: Record<string, unknown> = {}, coords: unknown[] = [85.5, 27.7, 10]) => ({
  id: 'us2000abcd', properties: { mag: 4.6, magType: 'mb', time: Date.parse('2015-04-26T00:00:00Z'), place: '20 km E of Kodári, Nepal', ...props }, geometry: { coordinates: coords }, ...over,
});

describe('reading the catalogue', () => {
  test('one request for the box and the year', () => {
    const url = gorkhaUrl();
    expect(url.startsWith('https://earthquake.usgs.gov/fdsnws/event/1/query?')).toBe(true);
    for (const part of ['minlatitude=27.2', 'maxlatitude=28.8', 'minlongitude=84', 'maxlongitude=86.8', 'minmagnitude=4', 'starttime=2015-04-25T06%3A11%3A00Z', 'endtime=2016-04-25T06%3A11%3A00Z']) expect(url).toContain(part);
  });
  test('a row: magnitude to one decimal, the place mended, "Nepal" alone is no place', () => {
    expect(parseGorkha({ features: [feature()] })).toEqual([{ id: 'us2000abcd', mag: 4.6, magType: 'mb', timeMs: Date.parse('2015-04-26T00:00:00Z'), lat: 27.7, lon: 85.5, depthKm: 10, place: '20 km E of Kodari, Nepal' }]);
    expect(parseGorkha({ features: [feature({}, { place: 'Nepal' })] })[0].place).toBeNull();
  });
  test('outside the box, the year or the magnitude, or not whole: left out', () => {
    const rows = parseGorkha({ features: [
      feature({}, {}, [87.5, 27.7, 10]), feature({}, { time: Date.parse('2016-05-01T00:00:00Z') }), feature({}, { mag: 3.9 }),
      feature({ id: 'x"><b>' }), feature({}, { mag: null }), feature({}, {}, [85.5]), null,
    ] });
    expect(rows).toEqual([]);
    expect(parseGorkha(null)).toEqual([]);
    expect(parseGorkha({ features: 'x' })).toEqual([]);
  });
});

describe('the committed table', () => {
  test('the main shock and the 12 May shock, at Nepal\'s times', () => {
    const main = GORKHA_QUAKES.find((q) => q.id === GORKHA_MAIN)!;
    expect(main.mag).toBe(7.8);
    expect(nepalTime(main.timeMs)).toBe('25 April 2015, 11:56');
    const may = GORKHA_QUAKES.find((q) => q.mag === 7.3)!;
    expect(nepalTime(may.timeMs)).toBe('12 May 2015, 12:50');
  });
  test('about three hundred events, oldest first, none below magnitude 4', () => {
    expect(GORKHA_QUAKES.length).toBeGreaterThanOrEqual(250);
    expect(GORKHA_QUAKES.every((q) => q.mag >= 4)).toBe(true);
    for (let i = 1; i < GORKHA_QUAKES.length; i++) expect(GORKHA_QUAKES[i].timeMs).toBeGreaterThanOrEqual(GORKHA_QUAKES[i - 1].timeMs);
    expect(GORKHA_QUAKES[0].id).toBe(GORKHA_MAIN);
    expect(GORKHA_BUILT).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  test('counts by magnitude add up, and two of 7 and above', () => {
    const bands = byMagnitude(GORKHA_QUAKES);
    expect(bands.reduce((s, b) => s + b.count, 0)).toBe(GORKHA_QUAKES.length);
    expect(bands.find((b) => b.from === 7)!.count).toBe(2);
  });
  test('months from April 2015 to April 2016, by Nepal\'s calendar day, adding up', () => {
    const months = byMonth(GORKHA_QUAKES);
    expect(months[0].month).toBe('2015-04');
    expect(months.at(-1)!.month).toBe('2016-04');
    expect(months).toHaveLength(13);
    expect(months.reduce((s, m) => s + m.count, 0)).toBe(GORKHA_QUAKES.length);
  });
  test('most came in the first weeks', () => {
    expect(within(GORKHA_QUAKES, 1)).toBeGreaterThan(30);
    expect(within(GORKHA_QUAKES, 365)).toBe(GORKHA_QUAKES.length);
  });
  test('the note says what the list is not', () => {
    expect(GORKHA_NOTE).toMatch(/does not say which of them were aftershocks/);
    expect(GORKHA_NOTE).toMatch(/may be missing/);
    expect(GORKHA_NOTE).toMatch(/different kinds/);
  });
});

describe('the rules, on made-up events', () => {
  const q = (id: string, iso: string, mag = 4.5): GorkhaQuake => ({ id, mag, magType: 'mb', timeMs: Date.parse(iso), lat: 27.7, lon: 85.5, depthKm: 10, place: null });
  const main = q(GORKHA_MAIN, '2015-04-25T06:11:25.950Z', 7.8);
  test('a month is Nepal\'s: 30 April 18:30 UTC is already May in Nepal', () => {
    const months = byMonth([main, q('a', '2015-04-30T18:30:00Z'), q('b', '2015-04-30T18:00:00Z')]);
    expect(months.find((m) => m.month === '2015-04')!.count).toBe(2);
    expect(months.find((m) => m.month === '2015-05')!.count).toBe(1);
  });
  test('"within a day" counts from the main shock itself, to the second', () => {
    const list = [main, q('a', '2015-04-26T06:11:25.000Z'), q('b', '2015-04-26T06:11:26.000Z')];
    expect(within(list, 1)).toBe(2);
  });
  test('the largest after the main shock is not the main shock', () => {
    expect(largestAfter([main, q('a', '2015-05-12T07:05:00Z', 7.3), q('b', '2015-04-25T06:45:00Z', 6.6)])!.id).toBe('a');
    expect(largestAfter([main])).toBeUndefined();
    expect(largestAfter(GORKHA_QUAKES)!.id).toBe('us20002ejl');
  });
  test('only earthquakes', () => {
    expect(parseGorkha({ features: [feature({}, { type: 'explosion' })] })).toEqual([]);
    expect(gorkhaUrl()).toContain('eventtype=earthquake');
  });
});
