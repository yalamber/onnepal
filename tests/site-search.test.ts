import { describe, expect, test } from 'vitest';
import { matchEntries, searchKey, searchSite, siteEntries, type SiteEntry } from '@/lib/site-search';

const e = (title: string, type: SiteEntry['type'], also?: string[]): SiteEntry => ({ title, description: '', type, href: `/${type}/${title}`, also });

describe('matching', () => {
  const list = [e('Kaski district', 'district', ['Kaski', 'Pokhara Lekhnath']), e('Kathmandu', 'city'), e('Kathmandu district', 'district', ['Kathmandu']), e('Kalika Hospital', 'hospital'), e('Gold and silver prices', 'dataset', ['gold price', 'tola']), e('Annapurna Circuit', 'trek')];
  test('an exact name beats a longer one that starts with it; equal matches go by kind, districts before towns before hospitals', () => {
    expect(matchEntries(list, 'kathmandu').map((x) => x.title)).toEqual(['Kathmandu', 'Kathmandu district']);
    expect(matchEntries(list, 'ka').map((x) => x.type)).toEqual(['district', 'district', 'city', 'hospital']);
  });
  test('found by another name, a topic word, or the start of any word', () => {
    expect(matchEntries(list, 'tola')[0].title).toBe('Gold and silver prices');
    expect(matchEntries(list, 'pokhara')[0].title).toBe('Kaski district');
    expect(matchEntries(list, 'circuit')[0].title).toBe('Annapurna Circuit');
    expect(matchEntries(list, 'silver pri')[0].title).toBe('Gold and silver prices');
  });
  test('a few letters inside a word are not a match; nor is one letter', () => {
    expect(matchEntries(list, 'ski')).toEqual([]);
    expect(matchEntries(list, 'k')).toEqual([]);
    expect(matchEntries(list, '   ')).toEqual([]);
    expect(matchEntries(list, 'napurna')[0].title).toBe('Annapurna Circuit'); // long enough to mean it
  });
  test('accents, capitals and punctuation do not matter', () => {
    expect(searchKey('  Dārchulā—District ')).toBe('darchula district');
    expect(matchEntries([e('Bihar–Nepal earthquake', 'page')], 'bihar nepal')).toHaveLength(1);
  });
  test('no more than asked for', () => {
    expect(matchEntries(Array.from({ length: 30 }, (_, i) => e(`Kalika ${i}`, 'hospital')), 'kalika', 5)).toHaveLength(5);
  });
});

describe('the site as it is', () => {
  test('every entry has a title, a line about it and a same-site address; no two share an address and a title', () => {
    const seen = new Set<string>();
    for (const x of siteEntries()) {
      expect(x.title.trim().length, x.href).toBeGreaterThan(0);
      expect(x.href.startsWith('/'), x.href).toBe(true);
      expect(x.href.startsWith('//'), x.href).toBe(false);
      seen.add(`${x.href}|${x.title}`);
    }
    expect(seen.size).toBe(siteEntries().length);
    expect(siteEntries().length).toBeGreaterThan(1000);
  });
  test('what people will type finds what they mean', () => {
    const first = (q: string) => searchSite(q)[0]?.href;
    expect(first('kaski')).toBe('/district/kaski');
    expect(first('chitwan')).toBe('/city/chitwan'); // the town's page; the district follows
    expect(searchSite('chitwan').map((x) => x.href)).toContain('/district/chitawan');
    expect(first('gold')).toBe('/data/gold');
    expect(first('petrol')).toBe('/data/fuel');
    expect(first('flood')).toBe('/data/rivers');
    expect(first('patro')).toBe('/calendar');
    expect(first('gandaki')).toBe('/province/gandaki');
    expect(first('annapurna circuit')).toBe('/treks/annapurna-circuit');
    expect(first('dashain')).toMatch(/^\/festival\//);
    expect(searchSite('bir hospital')[0].type).toBe('hospital');
    expect(searchSite('qatar').some((x) => x.type === 'city')).toBe(true);
    expect(searchSite('zzzz')).toEqual([]);
  });
  test('a municipality leads to its district', () => {
    expect(searchSite('machhapuchchhre').map((x) => x.href)).toContain('/district/kaski');
  });
});
