import { describe, expect, test } from 'vitest';
import { ALSO_WRITTEN, DISTRICTS, LOCAL_LEVEL_TYPES, PROVINCE_LIST, provinceBySlug, provinceTreks, canonicalDistrictSlug, districtBySlug, districtMapHref, districtSlug, districtTowns, districtTreks, districtsByProvince, localLevelSummary } from '@/lib/districts';
import { NEPAL_CITIES } from '@/lib/nepal-cities';
import { cityFacts } from '@/lib/city-facts';
import { districtPopulation } from '@/lib/population';
import { TREKS } from '@/lib/treks';
import { decodeState } from '@/lib/map/hash';

describe('the districts, as built', () => {
  test('77 of them, each with its own address, in seven provinces', () => {
    expect(DISTRICTS).toHaveLength(77);
    expect(new Set(DISTRICTS.map((d) => d.slug)).size).toBe(77);
    expect(districtsByProvince().map((g) => [g.province, g.districts.length])).toEqual([['Koshi', 14], ['Madhesh', 8], ['Bagmati', 13], ['Gandaki', 11], ['Lumbini', 12], ['Karnali', 10], ['Sudurpashchim', 9]]);
    for (const d of DISTRICTS) expect(d.slug, d.name).toBe(districtSlug(d.name));
  });
  test('addresses are plain and stay as they are: links depend on them', () => {
    expect(districtSlug('Nawalparasi East')).toBe('nawalparasi-east');
    expect(districtSlug(' Rukum West ')).toBe('rukum-west');
    expect(districtBySlug('kabhrepalanchok')?.name).toBe('Kabhrepalanchok');
    expect(districtBySlug('Kaski')).toBeUndefined();
    expect(districtBySlug('atlantis')).toBeUndefined();
  });
  test('Nepal\'s 753 local levels, each in one district and of a known kind, cities first', () => {
    expect(DISTRICTS.reduce((a, d) => a + d.localLevels.length, 0)).toBe(753);
    const kinds = new Map<string, number>();
    for (const d of DISTRICTS) {
      expect(d.localLevels.length, d.name).toBeGreaterThan(0);
      for (const l of d.localLevels) {
        expect(LOCAL_LEVEL_TYPES as readonly string[], `${d.name}: ${l.name}`).toContain(l.type);
        kinds.set(l.type, (kinds.get(l.type) ?? 0) + 1);
      }
    }
    expect(Object.fromEntries(kinds)).toEqual({ 'Metropolitan City': 6, 'Sub-Metropolitan City': 11, Municipality: 276, 'Rural Municipality': 460 });
    expect(districtBySlug('kathmandu')!.localLevels[0]).toEqual({ name: 'Kathmandu', type: 'Metropolitan City' });
    expect(districtBySlug('kaski')!.localLevels[0]).toEqual({ name: 'Pokhara Lekhnath', type: 'Metropolitan City' });
  });
  test('every district has people to show, an extent inside Nepal, and counts that are counts', () => {
    for (const d of DISTRICTS) {
      expect(districtPopulation(d.name), d.name).toBeDefined();
      expect(districtPopulation(d.name)!.province, d.name).toBe(d.province);
      const [w, s, e, n] = d.bbox;
      expect(w, d.name).toBeGreaterThan(80);
      expect(e, d.name).toBeLessThan(88.3);
      expect(s, d.name).toBeGreaterThan(26.3);
      expect(n, d.name).toBeLessThan(30.5);
      expect(e - w, d.name).toBeGreaterThan(0.05);
      for (const v of Object.values(d.mapped)) expect(Number.isInteger(v) && v >= 0, d.name).toBe(true);
    }
  });
});

describe('what a district page joins on', () => {
  test('treks name their districts as the districts are named here', () => {
    const names = new Set(DISTRICTS.map((d) => d.name));
    for (const t of TREKS) for (const d of t.districts) expect(names.has(d), `${t.slug}: ${d}`).toBe(true);
    const khumbu = districtTreks('Solukhumbu');
    expect(khumbu.length).toBeGreaterThan(3);
    expect(khumbu[0].lengthKm).toBeGreaterThanOrEqual(khumbu[1].lengthKm);
    expect(districtTreks('Bara')).toEqual([]);
  });
  test('towns with a page are listed under their district', () => {
    expect(districtTowns('Kaski').map((t) => t.slug)).toContain('pokhara');
    expect(districtTowns('Kathmandu').map((t) => t.slug)).toContain('kathmandu');
  });
});

describe('the wording', () => {
  test('local levels in a sentence', () => {
    expect(localLevelSummary(districtBySlug('kaski')!.localLevels)).toBe('1 metropolitan city and 4 rural municipalities');
    expect(localLevelSummary([{ type: 'Municipality' }, { type: 'Municipality' }, { type: 'Rural Municipality' }, { type: 'Sub-Metropolitan City' }])).toBe('1 sub-metropolitan city, 2 municipalities and 1 rural municipality');
    expect(localLevelSummary([{ type: 'Metropolitan City' }, { type: 'Metropolitan City' }])).toBe('2 metropolitan cities');
    expect(localLevelSummary([])).toBe('');
  });
  test('a link to the full map frames the district with the layers asked for', () => {
    const href = districtMapHref(districtBySlug('kaski')!, ['districts', 'health']);
    const state = decodeState(href.slice(href.indexOf('#')));
    expect(state.overlays).toEqual(['districts', 'health']);
    expect(state.lat).toBeGreaterThan(28.1);
    expect(state.lat).toBeLessThan(28.7);
    expect(state.zoom).toBeGreaterThanOrEqual(7);
    expect(state.zoom).toBeLessThanOrEqual(12);
  });
});

describe('finding a district by another spelling', () => {
  const known = DISTRICTS.map((d) => d.slug);
  test('common spellings and capital letters lead to the page', () => {
    expect(canonicalDistrictSlug('chitwan', known)).toBe('chitawan');
    expect(canonicalDistrictSlug('Kavre', known)).toBe('kabhrepalanchok');
    expect(canonicalDistrictSlug('kavrepalanchok', known)).toBe('kabhrepalanchok');
    expect(canonicalDistrictSlug('nawalpur', known)).toBe('nawalparasi-east');
    expect(canonicalDistrictSlug('Kaski', known)).toBe('kaski');
    expect(canonicalDistrictSlug('kaski', known)).toBe('kaski');
    expect(canonicalDistrictSlug('eastern-rukum', known)).toBe('rukum-east');
    expect(canonicalDistrictSlug('atlantis', known)).toBeNull();
    expect(canonicalDistrictSlug('', known)).toBeNull();
  });
  test('every other spelling belongs to a real district and is not itself a district\'s address', () => {
    for (const [slug, others] of Object.entries(ALSO_WRITTEN)) {
      expect(known, slug).toContain(slug);
      for (const o of others) expect(known, o).not.toContain(districtSlug(o));
    }
  });
});

describe('links into and out of district pages', () => {
  test('every town page\'s district has a page', () => {
    for (const c of NEPAL_CITIES) {
      const f = cityFacts(c.slug);
      if (f) expect(districtBySlug(districtSlug(f.district)), `${c.slug}: ${f.district}`).toBeDefined();
    }
  });
  test('the layers a district page opens on the map all exist, for the smallest district and the largest', () => {
    for (const slug of ['bhaktapur', 'dolpa', 'humla', 'kaski']) {
      for (const layers of [['districts', 'health'], ['districts', 'pharmacy'], ['districts', 'money'], ['districts', 'fuel'], ['districts', 'police'], ['districts', 'locallevels']]) {
        const href = districtMapHref(districtBySlug(slug)!, layers);
        const state = decodeState(href.slice(href.indexOf('#')));
        expect(state.overlays, href).toEqual(layers);
        expect(state.zoom, href).toBeGreaterThanOrEqual(7);
        expect(state.zoom, href).toBeLessThanOrEqual(12);
      }
    }
  });
});

describe('the seven provinces', () => {
  test('each has its districts, a capital and an extent that holds them', () => {
    expect(PROVINCE_LIST.map((p) => [p.slug, p.districts.length, p.capital])).toEqual([
      ['koshi', 14, 'Biratnagar'], ['madhesh', 8, 'Janakpur'], ['bagmati', 13, 'Hetauda'], ['gandaki', 11, 'Pokhara'],
      ['lumbini', 12, 'Deukhuri'], ['karnali', 10, 'Birendranagar'], ['sudurpashchim', 9, 'Godawari'],
    ]);
    for (const p of PROVINCE_LIST) {
      for (const d of p.districts) {
        expect(d.bbox[0], d.name).toBeGreaterThanOrEqual(p.bbox[0]);
        expect(d.bbox[3], d.name).toBeLessThanOrEqual(p.bbox[3]);
      }
    }
  });
  test('found by address in any capitals; nothing else is a province', () => {
    expect(provinceBySlug('Koshi')?.slug).toBe('koshi');
    expect(provinceBySlug('gandaki')?.name).toBe('Gandaki');
    expect(provinceBySlug('kaski')).toBeNull();
    expect(provinceBySlug('')).toBeNull();
  });
  test('treks are listed under every province they cross, longest first', () => {
    const gandaki = provinceTreks('Gandaki');
    expect(gandaki.length).toBeGreaterThan(10);
    expect(gandaki[0].lengthKm).toBeGreaterThanOrEqual(gandaki[1].lengthKm);
    expect(gandaki.every((t) => t.provinces.includes('Gandaki'))).toBe(true);
    expect(TREKS.every((t) => t.provinces.every((p) => PROVINCE_LIST.some((x) => x.name === p)))).toBe(true);
  });
  test('the link to the full map frames the whole province', () => {
    const href = districtMapHref(provinceBySlug('karnali')!, ['provinces', 'districts']);
    const state = decodeState(href.slice(href.indexOf('#')));
    expect(state.overlays).toEqual(['provinces', 'districts']);
    expect(state.zoom).toBeGreaterThanOrEqual(7);
    expect(state.zoom).toBeLessThan(9);
  });
});
