import { describe, it, expect } from 'vitest';
import { gazetteer, searchNames } from '@/lib/gazetteer';

const G = gazetteer();
const first = (q: string) => searchNames(q, G)[0];

describe('the place names', () => {
  it('holds the provinces, districts, local levels, towns and places to see', () => {
    const count = (k: string) => G.filter((e) => e.kind === k).length;
    expect(count('province')).toBe(7);
    expect(count('district')).toBe(77);
    expect(count('local level')).toBe(753);
    expect(count('town')).toBeGreaterThan(50);
    expect(count('place to see')).toBeGreaterThan(150);
  });

  it('finds a district by its name, another spelling or its Nepali name', () => {
    expect(first('Chitawan')).toMatchObject({ how: 'name', entry: { kind: 'district', name: 'Chitawan' } });
    expect(first('Chitwan')).toMatchObject({ how: 'other spelling', entry: { name: 'Chitawan' } });
    expect(first('chitwan district')).toMatchObject({ entry: { name: 'Chitawan' } });
    expect(first('Kavre')).toMatchObject({ how: 'other spelling', entry: { name: 'Kabhrepalanchok' } });
    expect(first('धादिङ')).toMatchObject({ how: 'nepali', entry: { name: 'Dhading' } });
    expect(first('कंचनपुर')).toMatchObject({ entry: { name: 'Kanchanpur' } }); // nasal written the other way
  });

  it('ranks a district before a town or local level of the same name', () => {
    const hits = searchNames('Kathmandu', G);
    expect(hits[0].entry.kind).toBe('district');
    expect(hits.map((h) => h.entry.kind)).toEqual(expect.arrayContaining(['district', 'town']));
  });

  it('finds local levels, with their type, district and province', () => {
    const h = searchNames('Khumbupasanglahmu', G)[0];
    expect(h.entry).toMatchObject({ kind: 'local level', detail: 'Rural Municipality', district: 'Solukhumbu', province: 'Koshi' });
  });

  it('finds provinces by their old numbers, and places to see by their other names', () => {
    expect(first('Province 3')).toMatchObject({ entry: { kind: 'province', name: 'Bagmati' } });
    expect(first('Boudhanath')).toMatchObject({ entry: { kind: 'place to see' } });
  });

  it('gives nothing for nothing, and names that contain a word only from three letters', () => {
    expect(searchNames('', G)).toEqual([]);
    expect(searchNames('zzzz', G)).toEqual([]);
    expect(searchNames('ka', G).every((h) => h.how !== 'contains')).toBe(true);
  });
});

describe('review fixes', () => {
  it('gives the names the headline matcher leaves out', () => {
    expect(first('पर्वत')).toMatchObject({ entry: { kind: 'district', name: 'Parbat' } });
    expect(first('मेचीनगर')).toMatchObject({ entry: { kind: 'town', name: 'Mechinagar' } });
  });

  it('links heritage properties to their heading, and does not take Kosi for the province', () => {
    const valley = G.find((e) => e.kind === 'place to see' && e.page === '/sights#heritage');
    expect(valley).toBeTruthy();
    expect(searchNames('Kosi', G).some((h) => h.entry.kind === 'province')).toBe(false);
  });
});
