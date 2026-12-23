import { describe, expect, test } from 'vitest';
import { DATA_SOURCES, OTHER_SOURCES } from '@/lib/sources';
import { DATASET_SOURCES } from '@/lib/open-data';
import { staticSitemapPaths } from '@/lib/sitemap-paths';

describe('the list of sources', () => {
  test('every dataset that names a source is on the list, with that source and licence', () => {
    expect(DATA_SOURCES.map((r) => r.href).sort()).toEqual(Object.keys(DATASET_SOURCES).map((s) => `/data/${s}`).sort());
    for (const r of DATA_SOURCES) {
      const s = DATASET_SOURCES[r.href.replace('/data/', '')];
      expect(r.source).toBe(s.name);
      expect(r.licence).toBe(s.license);
    }
  });
  test('every row says what, from whom, on what terms, how fresh and what to bear in mind', () => {
    for (const r of [...DATA_SOURCES, ...OTHER_SOURCES]) {
      for (const field of [r.what, r.source, r.licence, r.fresh, r.mind]) expect(field.trim().length, r.what).toBeGreaterThan(2);
      expect(r.href.startsWith('/'), r.what).toBe(true);
      expect(/^(https:\/\/|\/)/.test(r.sourceUrl), r.what).toBe(true);
      if (r.licenceUrl) expect(r.licenceUrl.startsWith('https://'), r.what).toBe(true);
    }
  });
  test('each row points at a page the site has', () => {
    // /news is a real page, kept out of the sitemap with the other unlisted pages (src/lib/not-listed.ts).
    const paths = new Set([...staticSitemapPaths().map((p) => p.path), '/news']);
    for (const r of [...DATA_SOURCES, ...OTHER_SOURCES]) expect(paths.has(r.href), `${r.what}: ${r.href}`).toBe(true);
  });
  test('what is not open data says so', () => {
    const row = (what: string) => OTHER_SOURCES.find((r) => r.what === what)!;
    expect(row('Headlines').licence).toMatch(/^Not open data/);
    expect(row('Headlines').mind).toMatch(/short excerpt/);
    expect(row('Cover photos on voices').licence).toMatch(/not an open licence/);
  });
  test('no two rows share a name', () => {
    const names = [...DATA_SOURCES, ...OTHER_SOURCES].map((r) => r.what);
    expect(new Set(names).size).toBe(names.length);
  });
  test('models and projections are called what they are', () => {
    const mind = (slug: string) => DATA_SOURCES.find((r) => r.href === `/data/${slug}`)!.mind;
    expect(mind('rivers')).toMatch(/not gauge readings or flood warnings/);
    expect(mind('population')).toMatch(/projection.*not census counts/);
    expect(mind('air')).toMatch(/model/);
    expect(mind('hospitals')).toMatch(/not a register/);
  });
});
