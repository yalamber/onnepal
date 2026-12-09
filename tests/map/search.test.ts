import { describe, test, expect } from 'vitest';
import { searchPlaces, type Place } from '@/lib/map/search';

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
