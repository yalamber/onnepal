import { describe, test, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { decodePolyline } from '@/lib/map/hash';
import { TREKS, TREKS_BUILT, trekByOsmId, trekBySlug } from '@/lib/treks';
import { trekPageForOsmId } from '@/lib/treks/ids';
import { lineLengthMeters } from '@/lib/map/geo';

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
  test('the small id table the map carries agrees with the index', () => {
    for (const t of TREKS) {
      if (t.traced) continue; // traced treks have no OpenStreetMap relation
      expect(trekPageForOsmId(t.osmId), t.slug).toEqual({ slug: t.slug, name: t.name });
      for (const id of t.memberIds ?? []) expect(TREKS.some((x) => x.slug === trekPageForOsmId(id)?.slug && x.memberIds?.includes(id)), String(id)).toBe(true);
    }
  });
  test('a leg shared by Everest Base Camp and Three Passes leads to Everest Base Camp, on the map and on the server', () => {
    expect(trekPageForOsmId(20257603)?.slug).toBe('everest-base-camp-trek');
    expect(trekByOsmId(20257603)?.slug).toBe('everest-base-camp-trek');
  });
  test('the length on the page is the length of the line in the download, to within 1%', () => {
    for (const t of TREKS) {
      const g = JSON.parse(readFileSync(geometryFile(t.slug), 'utf8')) as { sections: string[] };
      const km = g.sections.reduce((sum, s) => sum + lineLengthMeters(decodePolyline(s)), 0) / 1000;
      // 1%, or the 0.05 km the page's rounding to 0.1 km can account for on a short trek.
      expect(Math.abs(km - t.lengthKm), `${t.slug}: page ${t.lengthKm} km, file ${km.toFixed(2)} km`).toBeLessThan(Math.max(0.06, t.lengthKm * 0.01));
    }
  });
  test('the profile reaches the highest point of the section it draws', () => {
    const t = trekBySlug('manaslu-circuit')!;
    expect(Math.max(...t.profile.map((p) => p[1]))).toBe(t.highM);
  });
  test('treks traced by OnNepal are included, labelled, and plausible', () => {
    const gokyo = trekBySlug('gokyo-lakes-trek')!;
    expect(gokyo.traced?.via[0]).toBe('Namche Bazaar');
    expect(gokyo.traced?.via.at(-1)).toBe('Gokyo Ri');
    expect(gokyo.lengthKm).toBeGreaterThan(24);
    expect(gokyo.lengthKm).toBeLessThan(27);
    expect(gokyo.highM).toBeGreaterThan(5250);
    expect(gokyo.highM).toBeLessThan(5400);
    const poon = trekBySlug('ghorepani-poon-hill-trek')!;
    expect(poon.lengthKm).toBeGreaterThan(46);
    expect(poon.lengthKm).toBeLessThan(51);
    expect(poon.highM).toBeGreaterThan(3150);
    expect(poon.highM).toBeLessThan(3260);
    const mustang = trekBySlug('upper-mustang-trek')!;
    expect(mustang.lengthKm).toBeGreaterThan(70);
    expect(mustang.lengthKm).toBeLessThan(75);
    expect(mustang.highM).toBeGreaterThan(3980);
    expect(mustang.highM).toBeLessThan(4090);
    expect(mustang.traced?.roads).toBe(true);
    for (const t of [gokyo, poon, mustang]) {
      expect(t.sections).toBe(1);
      expect(t.osmId).toBeLessThan(0);
      expect(trekPageForOsmId(t.osmId)).toBeNull(); // not an OpenStreetMap relation
    }
  });
  test('the map id table holds only real OpenStreetMap ids', () => {
    const ids = JSON.parse(readFileSync('src/lib/treks/ids.json', 'utf8')) as Record<string, unknown>;
    for (const key of Object.keys(ids)) expect(Number(key), key).toBeGreaterThan(0);
  });
  test('the traced lines start and end where they say, and have no there-and-back stubs', () => {
    const line = (slug: string) => decodePolyline((JSON.parse(readFileSync(geometryFile(slug), 'utf8')) as { sections: string[] }).sections[0]);
    const near = (p: [number, number], lon: number, lat: number) => lineLengthMeters([p, [lon, lat]]) < 150;
    const gokyo = line('gokyo-lakes-trek');
    expect(near(gokyo[0], 86.714, 27.8069)).toBe(true); // Namche Bazaar
    expect(near(gokyo[gokyo.length - 1], 86.68298, 27.96112)).toBe(true); // Gokyo Ri
    const poon = line('ghorepani-poon-hill-trek');
    expect(near(poon[0], 83.76791, 28.29814)).toBe(true); // Nayapul
    expect(lineLengthMeters([poon[0], poon[poon.length - 1]])).toBeLessThan(60); // a closed loop
    const mustang = line('upper-mustang-trek');
    expect(near(mustang[0], 83.7305, 28.78381)).toBe(true); // Jomsom
    expect(near(mustang[mustang.length - 1], 83.9563, 29.18284)).toBe(true); // Lo Manthang
    for (const l of [gokyo, poon, mustang]) {
      // No point where the line turns straight back on itself within 150 m and returns to the same spot.
      let stubs = 0;
      for (let i = 1; i < l.length - 1; i++) {
        if (lineLengthMeters([l[i - 1], l[i + 1]]) < 1 && lineLengthMeters([l[i - 1], l[i]]) < 150) {
          let k = 1;
          while (i - k - 1 >= 0 && i + k + 1 < l.length && lineLengthMeters([l[i - k - 1], l[i + k + 1]]) < 1) k++;
          if (lineLengthMeters(l.slice(i - k, i + 1)) <= 150) stubs++;
        }
      }
      expect(stubs).toBe(0);
    }
  });
  test('an unknown slug finds nothing', () => {
    expect(trekBySlug('nope')).toBeNull();
    expect(trekBySlug('__proto__')).toBeNull();
  });
});
