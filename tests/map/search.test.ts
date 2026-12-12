import { describe, test, expect } from 'vitest';
import { searchPlaces, withSights, withTowns, type Place } from '@/lib/map/search';

const INDEX: Place[] = [
  { name: 'Gandaki', kind: 'province', lon: 84, lat: 28.3 },
  { name: 'Kaski', kind: 'district', lon: 84, lat: 28.3, detail: 'Gandaki' },
  { name: 'Pokhara', kind: 'city', lon: 83.9856, lat: 28.2096 },
  { name: 'Pokhara', kind: 'locallevel', lon: 83.98, lat: 28.22, detail: 'Metropolitan City · Kaski' },
  { name: 'Byas', kind: 'locallevel', lon: 84.27, lat: 28, detail: 'Municipality · Tanahu' },
  { name: 'Byas', kind: 'locallevel', lon: 80.8, lat: 30.1, detail: 'Rural Municipality · Darchula' },
  { name: 'Dārchulā', kind: 'district', lon: 80.7, lat: 29.9 },
  { name: 'Mount Everest', nameNe: 'सगरमाथा', kind: 'peak', lon: 86.925, lat: 27.988, detail: '8,849 m' },
  { name: 'Annapurna Circuit', kind: 'trek', lon: 84.1, lat: 28.6 },
  { name: 'Annapurna I', kind: 'peak', lon: 83.82, lat: 28.596, detail: '8,091 m' },
  { name: 'Lower Pokhari Danda', kind: 'peak', lon: 85, lat: 28, detail: '3,100 m' },
  { name: 'Kathmandu', kind: 'city', lon: 85.324, lat: 27.7172 },
];

const names = (r: Place[]) => r.map((p) => `${p.name}/${p.kind}`);

describe('searchPlaces', () => {
  test('prefix matches rank first, cities before local levels before peaks', () => {
    expect(names(searchPlaces(INDEX, 'pokh'))).toEqual(['Pokhara/city', 'Pokhara/locallevel', 'Lower Pokhari Danda/peak']);
  });
  test('same-named places are both offered, told apart by detail', () => {
    const r = searchPlaces(INDEX, 'byas');
    expect(r.map((p) => p.detail)).toEqual(['Municipality · Tanahu', 'Rural Municipality · Darchula']);
  });
  test('ignores case and diacritics', () => {
    expect(names(searchPlaces(INDEX, 'DARCHULA'))).toEqual(['Dārchulā/district']);
  });
  test('matches Nepali names', () => {
    expect(names(searchPlaces(INDEX, 'सगरमाथा'))).toEqual(['Mount Everest/peak']);
  });
  test('word-prefix beats substring; exact beats prefix', () => {
    expect(names(searchPlaces(INDEX, 'everest'))).toEqual(['Mount Everest/peak']);
    expect(names(searchPlaces(INDEX, 'annapurna'))[0]).toBe('Annapurna Circuit/trek');
    expect(names(searchPlaces(INDEX, 'annapurna i'))[0]).toBe('Annapurna I/peak');
  });
  test('empty queries and the limit', () => {
    expect(searchPlaces(INDEX, '')).toEqual([]);
    expect(searchPlaces(INDEX, '   ')).toEqual([]);
    expect(searchPlaces(INDEX, 'a', 3)).toHaveLength(3);
    expect(searchPlaces(INDEX, 'zzzz')).toEqual([]);
  });
});

describe('places to see and towns in the search', () => {
  const sights = [
    { id: 'Q889902', name: 'Boudha Stupa', kind: 'stupa' as const, lat: 27.72139, lon: 85.36194, wiki: 'Boudha_Stupa', ne: 'बौद्धनाथ', alt: ['Bauddhanath', 'Boudha', 'Boudhanath'], heritage: 'zone' as const, near: 'Kathmandu', km: 4 },
    { id: 'Q1192928', name: 'Phewa Lake', kind: 'lake' as const, lat: 28.21417, lon: 83.94722, wiki: 'Phewa_Lake', ne: 'फेवा ताल', alt: ['Fewa Lake', 'Fewa Tal'], near: 'Pokhara', km: 4 },
    { id: 'Q970717', name: 'Kathmandu Valley', kind: 'heritage' as const, lat: 27.7, lon: 85.3, wiki: 'Kathmandu_Valley', heritage: 'site' as const, noPin: true },
    { id: 'Q9213', name: 'Lumbini', kind: 'heritage' as const, lat: 27.4814, lon: 83.27583, wiki: 'Lumbini', heritage: 'site' as const },
  ];
  const towns = [
    { name: 'Pokhara', lat: 28.2096, lon: 83.9856 },   // already in the index as a city
    { name: 'Tansen', lat: 27.8673, lon: 83.5467 },    // not in it
    { name: 'Lumbini', lat: 27.48, lon: 83.27 },
  ];
  const index = withTowns(withSights(INDEX, sights), towns);

  test('a sight is found by its name, with what it is and where', () => {
    const [hit] = searchPlaces(index, 'phewa');
    expect(hit).toMatchObject({ name: 'Phewa Lake', kind: 'sight', nameNe: 'फेवा ताल', lon: 83.94722, lat: 28.21417, wiki: 'Phewa_Lake', sight: 'lake' });
    expect(hit.detail).toBe('Lake or pond · 4 km from Pokhara');
  });

  test('and by another name people use for it, or its Nepali name', () => {
    expect(names(searchPlaces(index, 'boudhanath'))).toEqual(['Boudha Stupa/sight']);
    expect(names(searchPlaces(index, 'fewa'))).toEqual(['Phewa Lake/sight']);
    expect(names(searchPlaces(index, 'बौद्ध'))).toEqual(['Boudha Stupa/sight']);
  });

  test('its own name outranks another place found by an alias', () => {
    const idx = withSights([], [
      { id: 'Q1', name: 'Boudha Stupa', kind: 'stupa' as const, lat: 27.7, lon: 85.3, wiki: 'A', alt: ['Shanti'] },
      { id: 'Q2', name: 'Shanti Stupa', kind: 'stupa' as const, lat: 28.2, lon: 83.9, wiki: 'B' },
    ]);
    expect(searchPlaces(idx, 'shanti').map((p) => p.name)).toEqual(['Shanti Stupa', 'Boudha Stupa']);
  });

  test('a place with no pin is not offered', () => {
    expect(searchPlaces(index, 'kathmandu valley')).toEqual([]);
  });

  test('a town comes before a sight of the same name, and both before peaks', () => {
    expect(names(searchPlaces(index, 'lumbini'))).toEqual(['Lumbini/city', 'Lumbini/sight']);
    expect(names(searchPlaces(index, 'pokh'))).toEqual(['Pokhara/city', 'Pokhara/locallevel', 'Lower Pokhari Danda/peak']);
  });

  test('towns the index lacks are added, and one it has is not added twice', () => {
    expect(names(searchPlaces(index, 'tansen'))).toEqual(['Tansen/city']);
    expect(index.filter((p) => p.kind === 'city' && p.name === 'Pokhara')).toHaveLength(1);
  });

  test('every place we list is findable by its own name and its other names', async () => {
    const { SIGHTS } = await import('@/lib/sights');
    const idx = withSights([], SIGHTS);
    expect(idx).toHaveLength(SIGHTS.filter((s) => !s.noPin).length);
    for (const q of ['pashupatinath', 'boudhanath', 'swayambhu', 'monkey temple', 'fewa lake', 'phewa', 'tengboche', 'gosaikunda', 'muktinath', 'patan durbar', 'basantapur', 'dharahara', 'rara']) {
      expect(searchPlaces(idx, q).length, q).toBeGreaterThan(0);
    }
    expect(searchPlaces(idx, 'boudhanath')[0].name).toBe('Boudha Stupa');
  });
});
