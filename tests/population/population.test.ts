import { describe, expect, test } from 'vitest';
import { OVERLAYS } from '@/lib/map/overlays';
import { decodeState } from '@/lib/map/hash';
import {
  POPULATION, DENSITY_CLASSES, density, densityClass, densityFill, districtPopulation, formatDensity, nationalTotals,
  POPULATION_NOTE, provinceTotals, roundPeople, share, sortDistricts, womenPer100Men, type DistrictPopulation,
} from '@/lib/population';

const d = (over: Partial<DistrictPopulation>): DistrictPopulation => ({
  name: 'X', province: 'P', total: 1000, female: 520, male: 480, under15: 300, working: 640, over65: 60, areaKm2: 10, ...over,
});

describe('the district table as built', () => {
  const rows = POPULATION.districts;
  test('77 districts, each once, in seven provinces', () => {
    expect(rows).toHaveLength(77);
    expect(new Set(rows.map((r) => r.name)).size).toBe(77);
    expect(new Set(rows.map((r) => r.province)).size).toBe(7);
  });
  test('every row adds up: women and men, and the three ages', () => {
    for (const r of rows) {
      expect(r.female + r.male, r.name).toBe(r.total);
      expect(r.under15 + r.working + r.over65, r.name).toBe(r.total);
      expect(r.areaKm2, r.name).toBeGreaterThan(50);
    }
  });
  test('the whole comes to the source\'s own national figure and about Nepal\'s area', () => {
    const all = nationalTotals(rows);
    expect(all.total).toBe(30_899_443); // npl_admpop_adm0_2023.csv, T_TL
    expect(all.female).toBe(15_776_443);
    expect(Math.abs(all.areaKm2 - 147_516) / 147_516).toBeLessThan(0.02);
  });
  test('the places everyone knows come out as expected', () => {
    expect(densityClass(density(districtPopulation('Kathmandu')!))).toBe(5);
    expect(densityClass(density(districtPopulation('Manang')!))).toBe(0);
    expect(districtPopulation(' kaski ')?.province).toBe('Gandaki');
    expect(districtPopulation('Atlantis')).toBeUndefined();
    expect(districtPopulation(null)).toBeUndefined();
  });
});

describe('the rules', () => {
  test('density and its class', () => {
    expect(density(d({ total: 1000, areaKm2: 10 }))).toBe(100);
    expect(density(d({ areaKm2: 0 }))).toBe(0);
    expect([49.9, 50, 199, 200, 799, 800, 5270].map(densityClass)).toEqual([0, 1, 2, 3, 4, 5, 5]);
    expect(DENSITY_CLASSES.map((c) => c.below)).toEqual([50, 100, 200, 400, 800, Infinity]);
  });
  test('a projection is shown to two figures, not to the last person', () => {
    expect(roundPeople(645_341)).toBe('650,000');
    expect(roundPeople(5_768)).toBe('5,800');
    expect(roundPeople(45_675)).toBe('46,000');
    expect(roundPeople(96)).toBe('96');
    expect(roundPeople(2_181_575)).toBe('2.2 million');
    expect(roundPeople(30_899_443)).toBe('31 million');
    expect(roundPeople(996_243)).toBe('1 million'); // rounds up across the million
    expect(roundPeople(100_000_000)).toBe('100 million');
    expect(roundPeople(0)).toBe('0');
  });
  test('density reads naturally at every size', () => {
    expect(formatDensity(5269.5)).toBe('5,270');
    expect(formatDensity(309.1)).toBe('309');
    expect(formatDensity(57.4)).toBe('57');
    expect(formatDensity(2.48)).toBe('2.5');
    expect(formatDensity(9.96)).toBe('10');
  });
  test('shares and the balance of women and men', () => {
    expect(share(300, 1000)).toBe('30%');
    expect(share(1, 0)).toBe('0%');
    expect(womenPer100Men(d({ female: 520, male: 480 }))).toBe(108);
    expect(womenPer100Men(d({ female: 2466, male: 3302 }))).toBe(75);
  });
  test('sorting does not disturb the list it was given', () => {
    const rows = [d({ name: 'B', total: 10, areaKm2: 1 }), d({ name: 'A', total: 10, areaKm2: 2 }), d({ name: 'C', total: 30, areaKm2: 100 })];
    expect(sortDistricts(rows, 'total', true).map((r) => r.name)).toEqual(['C', 'A', 'B']); // ties A to Z
    expect(sortDistricts(rows, 'density', true).map((r) => r.name)).toEqual(['B', 'A', 'C']);
    expect(sortDistricts(rows, 'name', false).map((r) => r.name)).toEqual(['A', 'B', 'C']);
    expect(sortDistricts(rows, 'name', true).map((r) => r.name)).toEqual(['C', 'B', 'A']);
    expect(rows.map((r) => r.name)).toEqual(['B', 'A', 'C']);
  });
  test('provinces are summed, most people first', () => {
    const p = provinceTotals([d({ province: 'Koshi', total: 5 }), d({ province: 'Bagmati', total: 20 }), d({ province: 'Koshi', total: 7 })]);
    expect(p.map((x) => [x.name, x.total, x.districts])).toEqual([['Bagmati', 20, 1], ['Koshi', 12, 2]]);
  });
  test('the map colours every district, by name', () => {
    const fill = densityFill(POPULATION.districts);
    expect(fill.slice(0, 2)).toEqual(['match', ['get', 'name']]);
    const named = fill.filter(Array.isArray).slice(1).flat();
    expect(named).toHaveLength(77);
    expect(fill[fill.length - 1]).toBe('rgba(0,0,0,0)');
    const kathmandu = fill.findIndex((x) => Array.isArray(x) && x.includes('Kathmandu'));
    expect(fill[kathmandu + 1]).toBe(DENSITY_CLASSES[5].color);
  });
});

describe('the density layer on the map', () => {
  const o = OVERLAYS.find((x) => x.key === 'density')!;
  test('it sits under the other layers and can be opened by link', () => {
    expect(o.under).toBe(true);
    expect(o.dataPage).toBe('/data/population');
    expect(decodeState('#o=density').overlays).toEqual(['density']);
  });
  test('it says, in the panel and in every popup, that this is a projection', () => {
    expect(o.legend).toMatch(/projection for 2023, not a census count/);
    expect(POPULATION_NOTE).toMatch(/not a census count.*2001 and 2011 censuses.*runs high/);
    expect(o.credit).toContain('creativecommons.org/licenses/by/3.0/igo/');
    expect(o.layers.map((l) => l.id)).toContain('ov-density-credit');
    const p = o.popup({ name: 'Kaski', province: 'Gandaki' });
    expect(p.title).toBe('Kaski District');
    expect(p.subtitle).toBe('Gandaki Province · a projection for 2023 (UNFPA), not a census count');
    expect(p.rows).toEqual([['People', 'about 650,000'], ['Per km²', '309'], ['Under 15', '21%'], ['65 and over', '7%'], ['Women per 100 men', '104']]);
    expect(p.link).toEqual({ href: '/district/kaski', label: 'Kaski district page' });
    expect(p.links).toEqual([{ href: '/data/population', label: 'All 77 districts' }]);
  });
  test('a district it has no numbers for still gets its name', () => {
    expect(o.popup({ name: 'Nowhere' })).toEqual({ title: 'Nowhere District', rows: [] });
  });
});
