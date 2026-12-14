import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import hor from '../../src/lib/elections/hor2026.json';
import local from '../../src/lib/elections/local2022.json';

/**
 * The committed constituency outlines (public/map-assets/constituencies.json, written by
 * scripts/map/build-constituencies.ts) and the transcription they are drawn from
 * (scripts/data/constituencies/wards.csv): the 165 House constituencies, and every ward of every
 * local level in exactly one of them.
 */
const ROOT = join(__dirname, '..', '..');
const shapes = JSON.parse(readFileSync(join(ROOT, 'public/map-assets/constituencies.json'), 'utf8')) as {
  type: string;
  credit: string;
  mitNotice: string;
  features: Array<{ properties: { slug: string; name: string; district: string; province: string; number: number }; geometry: { type: string; coordinates: unknown } }>;
};
const rows = readFileSync(join(ROOT, 'scripts/data/constituencies/wards.csv'), 'utf8').trim().split(/\r?\n/);
const constituencies = hor.constituencies as Array<{ slug: string; nameEn: string; district: string; province: string; number: number }>;
const levels = local.levels as Array<{ name: string; boundaryName?: string; district: string; wards: number }>;

describe('constituency outlines', () => {
  test('are the 165 constituencies, with their names', () => {
    expect(shapes.type).toBe('FeatureCollection');
    expect(shapes.features).toHaveLength(165);
    const bySlug = new Map(constituencies.map((c) => [c.slug, c]));
    expect(new Set(shapes.features.map((f) => f.properties.slug))).toEqual(new Set(bySlug.keys()));
    for (const f of shapes.features) {
      const c = bySlug.get(f.properties.slug)!;
      expect(f.properties).toEqual({ slug: c.slug, name: c.nameEn, district: c.district, province: c.province, number: c.number });
      expect(['Polygon', 'MultiPolygon']).toContain(f.geometry.type);
    }
  });

  test('carry the credits their sources ask for', () => {
    expect(shapes.credit).toMatch(/Election Commission of Nepal/);
    expect(shapes.credit).toMatch(/OpenStreetMap contributors \(ODbL\)/);
    expect(shapes.credit).toMatch(/MIT/);
    expect(shapes.mitNotice).toMatch(/Permission is hereby granted/);
  });

  test('every ward of every local level is in exactly one constituency', () => {
    expect(rows[0]).toBe('constituency,district,local_level,wards');
    const slugs = new Set(constituencies.map((c) => c.slug));
    const districtOf = new Map(constituencies.map((c) => [c.slug, c.district]));
    const count = new Map(levels.map((l) => [`${l.district}|${l.boundaryName ?? l.name}`, l.wards]));
    expect(count.size).toBe(753);
    const seen = new Map<string, string[]>();
    for (const line of rows.slice(1)) {
      const [slug, district, level, wards] = line.split(',');
      expect(slugs.has(slug)).toBe(true);
      expect(districtOf.get(slug)).toBe(district);
      const key = `${district}|${level}`;
      const n = count.get(key);
      expect(n, key).toBeDefined();
      const list = wards === 'all' ? Array.from({ length: n! }, (_, i) => i + 1) : wards.split(' ').map(Number);
      for (const w of list) {
        expect(w >= 1 && w <= n!, `${key} ward ${w}`).toBe(true);
        const k = `${key}|${w}`;
        seen.set(k, [...(seen.get(k) ?? []), slug]);
      }
    }
    for (const [key, n] of count) {
      for (let w = 1; w <= n; w++) expect(seen.get(`${key}|${w}`), `${key} ward ${w}`).toHaveLength(1);
    }
    expect(new Set(rows.slice(1).map((r) => r.split(',')[0])).size).toBe(165);
  });

  test('a district with one constituency is that constituency, whole', () => {
    const perDistrict = new Map<string, number>();
    for (const c of constituencies) perDistrict.set(c.district, (perDistrict.get(c.district) ?? 0) + 1);
    for (const line of rows.slice(1)) {
      const [, district, , wards] = line.split(',');
      if (perDistrict.get(district) === 1) expect(wards).toBe('all');
    }
  });
});
