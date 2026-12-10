import { describe, test, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { decodePolyline } from '@/lib/map/hash';
import { TREKS, TREKS_BUILT, trekByOsmId, trekBySlug } from '@/lib/treks';

const geometryFile = (slug: string) => `public/map-assets/treks/${slug}.json`;

describe('the committed trek index', () => {
  test('has a good number of treks, each with a unique, URL-safe slug', () => {
    expect(TREKS.length).toBeGreaterThanOrEqual(60);
    const slugs = TREKS.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9-]{1,80}$/);
    expect(TREKS_BUILT).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  test('every trek has a geometry file whose sections decode to real lines', () => {
    for (const t of TREKS) {
      expect(existsSync(geometryFile(t.slug)), t.slug).toBe(true);
      const g = JSON.parse(readFileSync(geometryFile(t.slug), 'utf8')) as { sections: string[] };
      expect(g.sections.length, t.slug).toBe(t.sections);
      for (const s of g.sections) expect(decodePolyline(s).length, t.slug).toBeGreaterThanOrEqual(2);
    }
  });
  test('only treks with at least 3 km mapped, and none of the curated exclusions', () => {
    for (const t of TREKS) expect(t.lengthKm, t.slug).toBeGreaterThanOrEqual(3);
    for (const t of TREKS) expect(t.name).not.toMatch(/South Col|North Col|gramin sadak/i);
    expect(trekByOsmId(17822898)).toBeNull();
  });
  test('the index stays small enough to ship in the server bundle', () => {
    expect(statSync('src/lib/treks/index.json').size).toBeLessThan(250_000);
  });
  test('Manaslu Circuit is a single line that crosses the Larkya La', () => {
    const t = trekBySlug('manaslu-circuit');
    expect(t?.completeness).toBe('one-line');
    expect(t?.highM).toBeGreaterThan(4800);
    expect(t?.highM).toBeLessThan(5400);
    expect(t?.districts).toContain('Gorkha');
    expect(t?.profile.length).toBeGreaterThan(50);
  });
  test('treks OpenStreetMap stores as a route of routes are included: Everest Base Camp and Three Passes', () => {
    const ebc = trekBySlug('everest-base-camp-trek');
    expect(ebc?.lengthKm).toBeGreaterThan(45);
    expect(ebc?.lengthKm).toBeLessThan(65);
    expect(ebc?.highM).toBeGreaterThan(5200);
    expect(ebc?.highM).toBeLessThan(5500);
    expect(ebc?.memberIds).toContain(20257596);
    expect(trekBySlug('three-passes-trek')?.lengthKm).toBeGreaterThan(80);
  });
  test('a line on the map that is one leg of such a trek leads to the trek', () => {
    expect(trekByOsmId(20257596)?.slug).toBe('everest-base-camp-trek');
    expect(trekByOsmId(1189003)?.slug).toBe('everest-base-camp-trek');
  });
  test('an unknown slug finds nothing', () => {
    expect(trekBySlug('nope')).toBeNull();
    expect(trekBySlug('__proto__')).toBeNull();
  });
});
