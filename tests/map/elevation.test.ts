import { describe, test, expect } from 'vitest';
import { decodeTerrarium, densify, sampleElevations, profileStats, type Raster } from '@/lib/map/elevation';

/** A 256×256 terrarium tile that decodes to `elev` metres everywhere. */
function flatTile(elev: number): Raster {
  const v = elev + 32768;
  const r = Math.floor(v / 256);
  const g = Math.floor(v % 256);
  const data = new Uint8ClampedArray(256 * 256 * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r; data[i + 1] = g; data[i + 2] = 0; data[i + 3] = 255;
  }
  return { width: 256, height: 256, data };
}

describe('decodeTerrarium', () => {
  test('sea level and just below', () => {
    expect(decodeTerrarium(128, 0, 0)).toBe(0);
    expect(decodeTerrarium(127, 255, 255)).toBeCloseTo(-0.0039, 4);
  });
  test('Everest-height value', () => {
    expect(decodeTerrarium(162, 144, 0)).toBe(8848);
  });
});

describe('densify', () => {
  const end: [number, number] = [85.0 + 1000 / 99_000, 27.0]; // ≈ 1 km east
  test('samples about every 30 m and keeps both ends', () => {
    const d = densify([[85.0, 27.0], end], 30);
    expect(d.length).toBeGreaterThanOrEqual(34);
    expect(d.length).toBeLessThanOrEqual(36);
    expect(d[0]).toEqual({ pt: [85.0, 27.0], dist: 0 });
    expect(d.at(-1)!.pt).toEqual(end);
    expect(d.at(-1)!.dist).toBeGreaterThan(950);
    expect(d.at(-1)!.dist).toBeLessThan(1050);
  });
  test('caps the sample count on long lines', () => {
    expect(densify([[80, 27], [88, 30]], 30, 2000)).toHaveLength(2000);
  });
  test('degenerate input', () => {
    expect(densify([])).toEqual([]);
    expect(densify([[85, 27]])).toEqual([{ pt: [85, 27], dist: 0 }]);
    expect(densify([[85, 27], [85, 27]])).toHaveLength(1);
  });
});

describe('sampleElevations', () => {
  test('reads elevations from tiles, fetching each tile once', async () => {
    const calls: string[] = [];
    const out = await sampleElevations(
      [[85.3, 27.7], [85.3001, 27.7001], [85.3002, 27.7002]],
      async (z, x, y) => { calls.push(`${z}/${x}/${y}`); return flatTile(1400); },
    );
    expect(out).toEqual([1400, 1400, 1400]);
    expect(calls).toEqual(['12/3018/1719']);
  });

  test('a tile that fails to load yields NaN for its points only', async () => {
    let n = 0;
    const out = await sampleElevations(
      [[85.3, 27.7], [86.9, 27.9]],
      async () => { if (n++ === 0) throw new Error('404'); return flatTile(2000); },
    );
    expect(out.filter(Number.isNaN)).toHaveLength(1);
    expect(out.filter((v) => v === 2000)).toHaveLength(1);
  });
});

describe('profileStats', () => {
  test('sums climbs and drops', () => {
    expect(profileStats([0, 10, 5, 15], 1)).toEqual({ ascent: 20, descent: 5, min: 0, max: 15 });
  });
  test('skips gaps from failed tiles', () => {
    expect(profileStats([NaN, 100, 120, NaN, 110], 1)).toEqual({ ascent: 20, descent: 10, min: 100, max: 120 });
  });
  test('smoothing removes sensor-scale jitter from the totals', () => {
    const jitter = Array.from({ length: 200 }, (_, i) => 1000 + (i % 2 ? 1.5 : -1.5));
    expect(profileStats(jitter, 1).ascent).toBeGreaterThan(250);
    expect(profileStats(jitter, 5).ascent).toBeLessThan(70);
  });
  test('nothing usable', () => {
    expect(profileStats([NaN, NaN])).toEqual({ ascent: 0, descent: 0, min: NaN, max: NaN });
    expect(profileStats([])).toEqual({ ascent: 0, descent: 0, min: NaN, max: NaN });
  });
});
