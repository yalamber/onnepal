import { describe, test, expect } from 'vitest';
import type { LngLat } from '@/lib/map/geo';
import { assignSlugs, containing, passesThrough, sampleProfile, trekSlug } from '@/lib/treks/facts';

describe('trekSlug', () => {
  test('lowercase words joined by hyphens', () => {
    expect(trekSlug('Annapurna Circuit')).toBe('annapurna-circuit');
    expect(trekSlug('DHORPATAN TREK')).toBe('dhorpatan-trek');
    expect(trekSlug('Kanchendjunga 1: Suketar - Base Camp')).toBe('kanchendjunga-1-suketar-base-camp');
    expect(trekSlug('  Tsum   Valley / Mu Gompa ')).toBe('tsum-valley-mu-gompa');
  });
  test('accents are flattened and a name with no Latin letters still gets a slug', () => {
    expect(trekSlug('Séti Kholā')).toBe('seti-khola');
    expect(trekSlug('लाङटाङ')).toBe('trek');
  });
  test('never longer than 80 characters and never ends in a hyphen', () => {
    const s = trekSlug('a'.repeat(60) + ' ' + 'b'.repeat(60));
    expect(s.length).toBeLessThanOrEqual(80);
    expect(s.endsWith('-')).toBe(false);
  });
});

describe('assignSlugs', () => {
  const items = [{ osmId: 1, name: 'Manaslu' }, { osmId: 2, name: 'Manaslu' }, { osmId: 3, name: 'Langtang Trek' }];
  test('a repeated name gets the relation id appended', () => {
    expect(assignSlugs(items, {})).toEqual({ 1: 'manaslu', 2: 'manaslu-2', 3: 'langtang-trek' });
  });
  test('does not depend on the order the relations arrive in', () => {
    expect(assignSlugs([...items].reverse(), {})).toEqual(assignSlugs(items, {}));
  });
  test('a relation keeps the slug it had in the previous build, even if renamed', () => {
    expect(assignSlugs([{ osmId: 3, name: 'Langtang Valley Trek' }], { 3: 'langtang-trek' })).toEqual({ 3: 'langtang-trek' });
  });
  test('a new relation cannot take a slug an existing one holds', () => {
    expect(assignSlugs([{ osmId: 9, name: 'Manaslu' }, { osmId: 2, name: 'Other' }], { 2: 'manaslu' })).toEqual({ 2: 'manaslu', 9: 'manaslu-9' });
  });
});

describe('containing and passesThrough', () => {
  const square = (x: number, y: number, size = 1): LngLat[] => [[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]];
  const west = { name: 'West', rings: [[square(80, 27)]] };
  const east = { name: 'East', rings: [[square(81, 27), square(81.4, 27.4, 0.2)]] }; // with a hole
  test('the polygon a point is in', () => {
    expect(containing([80.5, 27.5], [west, east])).toBe('West');
    expect(containing([81.2, 27.2], [west, east])).toBe('East');
    expect(containing([81.5, 27.5], [west, east])).toBeNull(); // in the hole
    expect(containing([85, 27.5], [west, east])).toBeNull();
  });
  test('every polygon a route passes through, in the order met, once each', () => {
    const route: LngLat[][] = [[[80.2, 27.5], [80.9, 27.5], [81.2, 27.2], [80.5, 27.2]]];
    expect(passesThrough(route, [east, west])).toEqual(['West', 'East']);
  });
});

describe('sampleProfile', () => {
  const dists = Array.from({ length: 1001 }, (_, i) => i * 50); // 0 … 50 km in metres
  const elev = dists.map((d) => 1000 + d / 25 + 0.44);
  test('a fixed number of evenly spaced points from start to end', () => {
    const p = sampleProfile(dists, elev, 160);
    expect(p).toHaveLength(160);
    expect(p[0]).toEqual([0, 1000]);
    expect(p[159][0]).toBe(50);
    expect(p[159][1]).toBe(3000);
  });
  test('distances to 0.1 km and heights to the metre', () => {
    for (const [km, m] of sampleProfile(dists, elev, 40)) {
      expect(Number.isInteger(m)).toBe(true);
      expect(Math.abs(km * 10 - Math.round(km * 10))).toBeLessThan(1e-9);
    }
  });
  test('a short route gives what it has; an empty one gives nothing', () => {
    expect(sampleProfile([0, 40], [100, 110], 160)).toHaveLength(2);
    expect(sampleProfile([], [], 160)).toEqual([]);
  });
  test('a sharp high point or low point between samples is not lost', () => {
    const d = Array.from({ length: 1001 }, (_, i) => i * 50);
    const e = d.map(() => 2000);
    e[333] = 5154; // a pass
    e[777] = 523;  // a gorge
    const p = sampleProfile(d, e, 120);
    expect(p).toHaveLength(120);
    expect(Math.max(...p.map((x) => x[1]))).toBe(5154);
    expect(Math.min(...p.map((x) => x[1]))).toBe(523);
    for (let i = 1; i < p.length; i++) expect(p[i][0]).toBeGreaterThanOrEqual(p[i - 1][0]);
  });
});
