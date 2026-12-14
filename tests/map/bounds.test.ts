import { describe, expect, test } from 'vitest';
import { NEPAL_BOUNDS } from '@/lib/map/hash';
import { fitZoom, nepalLimits, viewBounds } from '@/lib/map/bounds';

const contains = (outer: [[number, number], [number, number]], inner: [[number, number], [number, number]]) =>
  outer[0][0] <= inner[0][0] && outer[0][1] <= inner[0][1] && outer[1][0] >= inner[1][0] && outer[1][1] >= inner[1][1];

describe('keeping the map on Nepal', () => {
  test('the view at the fitting zoom just holds the country: one side exactly, the other with room', () => {
    for (const [w, h] of [[1400, 800], [2000, 700], [375, 700]]) {
      const z = fitZoom(NEPAL_BOUNDS, w, h);
      const v = viewBounds([84.125, 28.42], z, w, h);
      const lon = (v[1][0] - v[0][0]) / (NEPAL_BOUNDS[1][0] - NEPAL_BOUNDS[0][0]);
      const lat = (v[1][1] - v[0][1]) / (NEPAL_BOUNDS[1][1] - NEPAL_BOUNDS[0][1]);
      expect(Math.min(lon, lat)).toBeCloseTo(1, 2);
      expect(Math.max(lon, lat)).toBeGreaterThanOrEqual(0.999);
    }
  });

  test('padding for the tool column and layers panel leaves the country room beside them', () => {
    const plain = fitZoom(NEPAL_BOUNDS, 1440, 900);
    const panels = fitZoom(NEPAL_BOUNDS, 1440, 900, { top: 28, bottom: 28, left: 98, right: 316 });
    expect(panels).toBeLessThan(plain);
  });

  for (const [label, w, h] of [['desktop', 1440, 900], ['laptop', 1280, 720], ['phone', 375, 700], ['tablet', 768, 1024]] as const) {
    test(`${label}: the limit holds all of Nepal and not much more`, () => {
      const { maxBounds, minZoom } = nepalLimits(NEPAL_BOUNDS, w, h);
      expect(contains(maxBounds, NEPAL_BOUNDS)).toBe(true);
      // At the lowest zoom allowed the view still fits inside the limit (so MapLibre does not have to fight it)…
      const center: [number, number] = [(maxBounds[0][0] + maxBounds[1][0]) / 2, (maxBounds[0][1] + maxBounds[1][1]) / 2];
      const v = viewBounds(center, minZoom, w, h);
      expect(v[1][0] - v[0][0]).toBeLessThanOrEqual(maxBounds[1][0] - maxBounds[0][0] + 1e-6);
      // …and the limit is far tighter than the old one (72–96°E, 17–39°N).
      expect(maxBounds[1][0] - maxBounds[0][0]).toBeLessThan(w > h ? 12 : 24);
    });
  }

  test('a wide desktop stays within about a degree of the border', () => {
    const { maxBounds } = nepalLimits(NEPAL_BOUNDS, 1440, 900);
    expect(maxBounds[0][0]).toBeGreaterThan(78.5); // the west edge is 80.0°E; Delhi is at 77.2°E
    expect(maxBounds[1][0]).toBeLessThan(89.5); // the east edge 88.25°E
    expect(maxBounds[0][1]).toBeGreaterThan(25.4); // the south edge 26.3°N; Patna 25.6°N
    expect(maxBounds[1][1]).toBeLessThan(31.3);
  });
});
