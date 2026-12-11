import { describe, test, expect } from 'vitest';
import { finderItems, filterTreks, finderSummary, trekLine, LENGTH_BANDS, HEIGHT_BANDS, parseTrekFilter, type TrekFinderItem } from '@/lib/treks/finder';
import { TREKS } from '@/lib/treks';

const item = (over: Partial<TrekFinderItem>): TrekFinderItem => ({
  slug: 's', name: 'A trek', km: 40, highM: 3500, provinces: ['Gandaki'], bbox: [83, 28, 84, 29], ids: [1], traced: false, whole: true, ...over,
});
const ANY = { length: 'any', height: 'any', province: '', sort: 'name' } as const;

describe('finderItems', () => {
  const items = finderItems(TREKS);
  test('one entry per trek, with what the finder shows and what the map needs to draw it', () => {
    expect(items).toHaveLength(TREKS.length);
    const abc = items.find((i) => i.slug === 'annapurna-circuit')!;
    expect(abc).toMatchObject({ name: 'Annapurna Circuit', provinces: ['Gandaki'], traced: false });
    expect(abc.km).toBeGreaterThan(200);
    expect(abc.ids).toEqual([1187310]);
    expect(abc.bbox).toHaveLength(4);
  });
  test('a route made of other routes is drawn by its legs; a traced trek has no line in the tiles', () => {
    const ebc = TREKS.find((t) => t.slug === 'everest-base-camp-trek')!;
    expect(items.find((i) => i.slug === 'everest-base-camp-trek')!.ids).toEqual(ebc.memberIds);
    const poon = items.find((i) => i.slug === 'ghorepani-poon-hill-trek')!;
    expect(poon.traced).toBe(true);
    expect(poon.ids).toEqual([]);
  });
  test('nothing heavy is carried along', () => {
    expect(Object.keys(items[0]).sort()).toEqual(['bbox', 'highM', 'ids', 'km', 'name', 'provinces', 'slug', 'traced', 'whole']);
    expect(JSON.stringify(items).length).toBeLessThan(30_000);
  });
});

describe('filterTreks', () => {
  const items = [
    item({ slug: 'a', name: 'Short low', km: 12, highM: 2400, provinces: ['Bagmati'] }),
    item({ slug: 'b', name: 'Medium', km: 45, highM: 3900, provinces: ['Gandaki'] }),
    item({ slug: 'c', name: 'Long high', km: 110, highM: 5416, provinces: ['Gandaki', 'Karnali'] }),
    item({ slug: 'd', name: 'Epic', km: 238, highM: 5413, provinces: ['Koshi'] }),
    item({ slug: 'e', name: 'Unknown height', km: 30, highM: null, provinces: ['Koshi'] }),
  ];
  const slugs = (f: Partial<typeof ANY> | Record<string, string>) => filterTreks(items, { ...ANY, ...f } as never).map((i) => i.slug);
  test('everything, by name', () => {
    expect(slugs({})).toEqual(['d', 'c', 'b', 'a', 'e']);
  });
  test('by length', () => {
    expect(slugs({ length: 'short' })).toEqual(['a']);
    expect(slugs({ length: 'medium' })).toEqual(['b', 'e']);
    expect(slugs({ length: 'long' })).toEqual(['c']);
    expect(slugs({ length: 'epic' })).toEqual(['d']);
  });
  test('by highest point; a trek whose height is not known matches no height band', () => {
    expect(slugs({ height: 'low' })).toEqual(['a']);
    expect(slugs({ height: 'mid' })).toEqual(['b']);
    expect(slugs({ height: 'extreme' })).toEqual(['d', 'c']);
    expect(slugs({ height: 'high' })).toEqual([]);
  });
  test('by province: a trek in two provinces is found under either', () => {
    expect(slugs({ province: 'Karnali' })).toEqual(['c']);
    expect(slugs({ province: 'Gandaki' })).toEqual(['c', 'b']);
    expect(slugs({ province: 'Koshi', length: 'epic' })).toEqual(['d']);
  });
  test('sorted by length or height, greatest first; unknown heights last', () => {
    expect(slugs({ sort: 'length' })).toEqual(['d', 'c', 'b', 'e', 'a']);
    expect(slugs({ sort: 'height' })).toEqual(['c', 'd', 'b', 'a', 'e']);
  });
  test('the bands meet without gaps or overlaps', () => {
    for (const km of [0.5, 24.9, 25, 59.9, 60, 119.9, 120, 400]) {
      expect(LENGTH_BANDS.filter((b) => b.key !== 'any' && b.test(km)), String(km)).toHaveLength(1);
    }
    for (const m of [900, 2999, 3000, 3999, 4000, 4999, 5000, 6200]) {
      expect(HEIGHT_BANDS.filter((b) => b.key !== 'any' && b.test(m)), String(m)).toHaveLength(1);
    }
  });
});

describe('words and addresses', () => {
  test('how many were found', () => {
    expect(finderSummary(94, ANY)).toBe('94 treks');
    expect(finderSummary(1, { ...ANY, province: 'Karnali' })).toBe('1 trek in Karnali');
    expect(finderSummary(0, { ...ANY, length: 'epic', height: 'low' })).toBe('No trek matches. Loosen one of the filters.');
  });
  test('a trek in one line', () => {
    expect(trekLine(item({ km: 238.5, highM: 5413, provinces: ['Gandaki'], whole: false }))).toBe('239 km, up to 5,413 m, Gandaki, mapped in parts');
    expect(trekLine(item({ km: 8.34, highM: null, provinces: ['Bagmati', 'Koshi'] }))).toBe('8.3 km, Bagmati and Koshi');
    expect(trekLine(item({ km: 48, highM: 3210, provinces: ['Gandaki'], traced: true, whole: true }))).toBe('48 km, up to 3,210 m, Gandaki, traced by OnNepal');
  });
  test('a filter read from text is always a valid one', () => {
    expect(parseTrekFilter({ length: 'long', height: 'high', province: 'Gandaki', sort: 'height' })).toEqual({ length: 'long', height: 'high', province: 'Gandaki', sort: 'height' });
    expect(parseTrekFilter({ length: 'huge', height: 7, province: 'Atlantis', sort: 'x' })).toEqual(ANY);
    expect(parseTrekFilter(null)).toEqual(ANY);
  });
});
