import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { cellsInBox, countPlaces, heightSummary, heightZoom, inRing, sampleGrid, selfIntersects, shareOfBox, sharePct, shares, thin } from '@/lib/map/area-stats';
import { decodeNation, indexLevels, locate, type LevelShape } from '@/lib/coords';
import { POPULATION } from '@/lib/population';
import type { LngLat } from '@/lib/map/geo';

const square = (x: number, y: number, d: number): LngLat[] => [[x, y], [x + d, y], [x + d, y + d], [x, y + d]];

describe('sampling a shape', () => {
  it('spreads about the asked number of points inside it, and none outside', () => {
    const ring = square(85, 27, 0.2);
    const pts = sampleGrid(ring, 1000);
    expect(pts.length).toBeGreaterThan(600);
    expect(pts.length).toBeLessThan(1500);
    expect(pts.every((p) => inRing(p, ring))).toBe(true);
  });

  it('finds points in a thin or awkward shape, and gives shares that add up', () => {
    const thinRing: LngLat[] = [[85, 27], [85.5, 27], [85.5, 27.002], [85, 27.002]];
    expect(sampleGrid(thinRing, 500).length).toBeGreaterThan(0);
    const s = shares(['a', 'a', 'b', null]);
    expect(s).toEqual([{ key: 'a', share: 0.5 }, { key: 'b', share: 0.25 }]);
    expect(sharePct(0.004)).toBe('under 1%');
    expect(sharePct(0.62)).toBe('62%');
  });
});

describe('what is in a shape', () => {
  it('counts the indexed places inside, by kind', () => {
    const files = [{ f: [[0, 85.05, 27.05, 'A'], [1, 85.1, 27.1, 0], [5, 85.15, 27.15, 'P'], [1, 86, 28, 0]] as Array<[number, number, number, string | 0]> }];
    const c = countPlaces(files, square(85, 27, 0.2));
    expect(c).toMatchObject({ hospital: 1, fuel: 1, police: 1, atm: 0 });
  });

  it('names the half-degree squares a box touches', () => {
    expect(cellsInBox([85.1, 27.1, 85.6, 27.2])).toEqual(['170_54', '171_54']);
  });

  it('summarises heights, leaving out tiles that failed', () => {
    expect(heightSummary([1300, NaN, 1400, 1350])).toEqual({ min: 1300, max: 1400, median: 1350, count: 3 });
    expect(heightSummary([NaN])).toBeNull();
    expect(thin([1, 2, 3, 4, 5, 6], 3)).toEqual([1, 3, 5]);
    expect([heightZoom(50), heightZoom(1000), heightZoom(20000)]).toEqual([12, 10, 8]);
  });

  it('places the Kathmandu valley in its three districts, with the shares the map gives', () => {
    const file = JSON.parse(readFileSync('public/map-assets/locallevels-all.json', 'utf8')) as { levels: LevelShape[]; nation: string[] };
    const index = indexLevels(file.levels);
    const nation = decodeNation(file.nation);
    const valley: LngLat[] = [[85.25, 27.62], [85.45, 27.62], [85.45, 27.76], [85.25, 27.76]];
    const pts = sampleGrid(valley, 800);
    const d = shares(pts.map((p) => { const x = locate(p[0], p[1], index, nation); return x.kind === 'in' || x.kind === 'gap' ? x.level.district : null; }));
    expect(d.map((x) => x.key)).toEqual(expect.arrayContaining(['Kathmandu', 'Lalitpur', 'Bhaktapur']));
    expect(d[0].key).toBe('Kathmandu');
  });

  it('can look up every district the local levels name in the population table', () => {
    const file = JSON.parse(readFileSync('public/map-assets/locallevels-all.json', 'utf8')) as { levels: LevelShape[] };
    const names = new Set(POPULATION.districts.map((x) => x.name));
    for (const district of new Set(file.levels.map((l) => l.district))) expect(names.has(district), district).toBe(true);
  });
});

describe('review fixes', () => {
  it('never freezes on a sliver drawn by three clicks along a line', () => {
    for (const ring of [[[85, 27], [85.5, 27.5], [85.001, 27.00105]], [[85, 27], [85.5, 27.5], [85.0000001, 27.0000001]]] as LngLat[][]) {
      const t0 = Date.now();
      sampleGrid(ring, 1500);
      expect(Date.now() - t0).toBeLessThan(1500);
    }
  });

  it('knows a shape that crosses itself, and the share of its box it covers', () => {
    const bowtie: LngLat[] = [[85, 27], [85.2, 27.2], [85.2, 27], [85, 27.2]];
    expect(selfIntersects(bowtie)).toBe(true);
    expect(selfIntersects(square(85, 27, 0.2))).toBe(false);
    expect(shareOfBox(square(85, 27, 0.2))).toBeCloseTo(1, 2);
    expect(shareOfBox(bowtie)).toBeCloseTo(0.5, 1);
  });
});
