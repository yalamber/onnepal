import { describe, expect, test } from 'vitest';
import { COMPARE_NOTE, comparePair, compareRows, type CompareSide } from '@/lib/districts/compare';
import { DISTRICTS, canonicalDistrictSlug } from '@/lib/districts';
import { districtPopulation } from '@/lib/population';

const SLUGS = DISTRICTS.map((d) => d.slug);
const resolve = (s: string) => canonicalDistrictSlug(s, SLUGS);
const side = (slug: string, over: Partial<CompareSide> = {}): CompareSide => {
  const facts = DISTRICTS.find((d) => d.slug === slug)!;
  return { facts, people: districtPopulation(facts.name), hospitals: 3, treks: 2, towns: 1, ...over };
};

describe('choosing the two', () => {
  test('two known districts, by slug or another spelling', () => {
    expect(comparePair('kaski', 'chitwan', resolve)).toEqual({ a: 'kaski', b: 'chitawan', asked: true });
  });
  test('one asked: against Kathmandu, or Kaski when the one asked is Kathmandu', () => {
    expect(comparePair('jumla', undefined, resolve)).toEqual({ a: 'jumla', b: 'kathmandu', asked: true });
    expect(comparePair('kathmandu', 'nowhere', resolve)).toEqual({ a: 'kathmandu', b: 'kaski', asked: true });
    expect(comparePair(undefined, 'jumla', resolve)).toEqual({ a: 'kathmandu', b: 'jumla', asked: true });
  });
  test('the same district twice, or none: the usual pair', () => {
    expect(comparePair('kaski', 'kaski', resolve)).toEqual({ a: 'kaski', b: 'kathmandu', asked: true });
    expect(comparePair(undefined, undefined, resolve)).toEqual({ a: 'kathmandu', b: 'kaski', asked: false });
    expect(comparePair('nowhere', 'nothing', resolve)).toEqual({ a: 'kathmandu', b: 'kaski', asked: false });
  });
});

describe('the rows', () => {
  const rows = compareRows(side('kathmandu'), side('jumla', { hospitals: 0, treks: 0, towns: 0 }));
  const get = (label: string) => rows.find((r) => r.label === label)!;

  test('every row has both sides, in the groups the page shows', () => {
    for (const r of rows) {
      expect(r.a.length, r.label).toBeGreaterThan(0);
      expect(r.b.length, r.label).toBeGreaterThan(0);
    }
    expect([...new Set(rows.map((r) => r.group))]).toEqual(['Where', 'People', 'Mapped in OpenStreetMap', 'On OnNepal']);
  });
  test('people to two figures, as on the population page, and labelled a projection', () => {
    expect(get('People (projection)').a).toMatch(/^\d(\.\d)? million$|^\d,\d00,000$|^\d{2,3},000$/);
    expect(get('People per km²').a).not.toBe(get('People per km²').b);
  });
  test('a count of nothing is "none mapped" or "none", never 0', () => {
    for (const r of rows) {
      expect(r.a, r.label).not.toBe('0');
      expect(r.b, r.label).not.toBe('0');
    }
    expect(get('Of which named as hospitals').b).toBe('none mapped');
    expect(get('Treks crossing it').b).toBe('none');
    expect(get('Treks crossing it').a).toBe('2 treks');
    expect(get('Town pages').a).toBe('1 town');
  });
  test('a district with no population row shows a dash, not a guess', () => {
    const r = compareRows(side('kaski', { people: undefined }), side('jumla'));
    expect(r.find((x) => x.label === 'People (projection)')!.a).toBe('–');
  });
  test('local levels in words', () => {
    expect(get('Local levels').a).toMatch(/^\d+: 1 metropolitan city/);
  });
  test('the note says what the figures are and that none of it is a ranking', () => {
    expect(COMPARE_NOTE).toMatch(/projection/);
    expect(COMPARE_NOTE).toMatch(/not a register/);
    expect(COMPARE_NOTE).toMatch(/Nothing here says which district is better/);
  });
  test('every district has a population row to compare', () => {
    for (const d of DISTRICTS) expect(districtPopulation(d.name), d.name).toBeDefined();
  });
});

describe('"of which named as hospitals" is a part of the health facilities', () => {
  test('in every district, the hospitals listed by name are no more than the facilities mapped', async () => {
    const { hospitalsIn } = await import('@/lib/hospitals');
    for (const d of DISTRICTS) {
      expect(hospitalsIn(d.name).length, d.name).toBeLessThanOrEqual(d.mapped.hospitals + d.mapped.clinics);
    }
  });
});

describe('the compare JSON (read by the map\'s Compare tool)', () => {
  test('answers for two districts by any spelling, and refuses one district twice or an unknown one', async () => {
    const { GET } = await import('@/app/api/districts/compare/route');
    const ok = await GET(new Request('https://onnepal.com/api/districts/compare?a=Kaski&b=Chitwan'));
    expect(ok.status).toBe(200);
    const j = await ok.json() as { a: { slug: string }; b: { slug: string }; rows: Array<{ label: string }>; note: string };
    expect([j.a.slug, j.b.slug]).toEqual(['kaski', 'chitawan']);
    expect(j.rows.some((r) => r.label === 'People (projection)')).toBe(true);
    expect(j.note).toContain('not census counts');
    for (const q of ['a=kaski&b=kaski', 'a=kaski&b=atlantis', 'a=kaski']) {
      expect((await GET(new Request(`https://onnepal.com/api/districts/compare?${q}`))).status).toBe(400);
    }
  });
});
