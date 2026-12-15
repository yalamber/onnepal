import { describe, expect, it } from 'vitest';
import { districtsOf, filterHouse, filterLocal, houseRows, localRows, partyCounts, readFilter, searchKey } from '@/lib/elections/lists';

describe('lists of people elected', () => {
  const house = houseRows();
  const local = localRows();

  it('has the whole House and every head and deputy', () => {
    expect(house).toHaveLength(275);
    expect(house.filter((r) => r.kind === 'constituency')).toHaveLength(165);
    expect(local).toHaveLength(1506);
    expect(local.filter((r) => r.head)).toHaveLength(753);
  });

  it('gives party-list members the Commission’s spelling of their party', () => {
    const parties = new Set(house.filter((r) => r.kind === 'constituency').map((r) => r.party));
    for (const r of house.filter((x) => x.kind === 'party-list')) expect(parties.has(r.party) || r.party === 'Independent').toBe(true);
  });

  it('narrows by party, province, district and post', () => {
    const nc = filterHouse(house, { party: 'Nepali Congress' });
    expect(nc.length).toBeGreaterThan(0);
    expect(nc.every((r) => r.party === 'Nepali Congress')).toBe(true);
    const ktm = filterLocal(local, { district: 'Kathmandu', post: 'heads' });
    expect(ktm).toHaveLength(11);
    expect(filterLocal(local, { province: 'Karnali', post: 'deputies' }).every((r) => !r.head && r.province === 'Karnali')).toBe(true);
    expect(districtsOf(local, 'Karnali')).toContain('Jumla');
    expect(districtsOf(local, 'Karnali')).not.toContain('Kathmandu');
  });

  it('finds people and places by name, punctuation and case set aside, and in Nepali', () => {
    expect(searchKey('K.P. Sharma')).toBe('kpsharma');
    const one = local.find((r) => r.level.name === 'Kathmandu' && r.head)!;
    expect(filterLocal(local, { q: one.name.toUpperCase() })).toContainEqual(one);
    expect(filterLocal(local, { q: one.ne })).toContainEqual(one);
    expect(filterHouse(house, { q: 'kathmandu 1' }).some((r) => r.seat?.name === 'Kathmandu-1')).toBe(true);
  });

  it('sorts by votes, most first, and keeps the Commission’s order by place', () => {
    const v = filterHouse(house, { sort: 'votes' }).filter((r) => r.votes != null);
    for (let i = 1; i < v.length; i++) expect(v[i - 1].votes!).toBeGreaterThanOrEqual(v[i].votes!);
    const byPlace = filterHouse(house, {});
    expect(byPlace[0].province).toBe('Koshi');
    expect(byPlace.at(-1)!.kind).toBe('party-list');
  });

  it('counts parties, most first, and reads a query safely', () => {
    const c = partyCounts(house);
    expect(c.reduce((s, p) => s + p.n, 0)).toBe(275);
    expect(c[0].n).toBeGreaterThanOrEqual(c[1].n);
    expect(readFilter((k) => (k === 'q' ? '  ram  ' : k === 'sort' ? 'x'.repeat(50) : null))).toMatchObject({ q: 'ram', party: undefined });
  });
});
