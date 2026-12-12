import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ROADS, allPairPaths, orderPair, pairKind, pairPath, parsePairSlug, roadKm, roadLineFile, roadsFrom, straightKm, viaTowns, type RoadData } from '@/lib/distances';
import { nepalTowns } from '@/lib/nepal-cities';
import { roadQuery } from '@/lib/site-search';

const d: RoadData = {
  built: '2026-12-12',
  towns: ['kathmandu', 'pokhara', 'bharatpur', 'namche-bazaar', 'gorkha', 'ilam'],
  hubs: ['kathmandu', 'pokhara'],
  km: { 'kathmandu--pokhara': 200, 'kathmandu--bharatpur': 146, 'pokhara--bharatpur': 127, 'kathmandu--gorkha': 140, 'pokhara--gorkha': 106 },
  via: { 'kathmandu--pokhara': ['gorkha'], 'kathmandu--bharatpur': [] },
  noRoad: { 'namche-bazaar': 9000 },
  skipped: { 'kathmandu--ilam': 'every route leaves Nepal' },
};

describe('a pair of towns', () => {
  it('has one order, whichever way it is asked', () => {
    expect(orderPair('pokhara', 'kathmandu', d)).toEqual(['kathmandu', 'pokhara']);
    expect(orderPair('kathmandu', 'pokhara', d)).toEqual(['kathmandu', 'pokhara']);
    expect(orderPair('kathmandu', 'kathmandu', d)).toBeNull();
    expect(orderPair('kathmandu', 'atlantis', d)).toBeNull();
  });

  it('has the same distance both ways, and none where none is held', () => {
    expect(roadKm('pokhara', 'kathmandu', d)).toBe(200);
    expect(roadKm('kathmandu', 'pokhara', d)).toBe(200);
    expect(roadKm('gorkha', 'bharatpur', d)).toBeNull(); // neither is a hub
    expect(roadKm('kathmandu', 'namche-bazaar', d)).toBeNull();
    expect(roadKm('kathmandu', 'constructor', d)).toBeNull();
  });

  it('is read from an address, hyphens in town names and all', () => {
    expect(parsePairSlug('kathmandu-to-pokhara', d)).toEqual(['kathmandu', 'pokhara']);
    expect(parsePairSlug('Pokhara-to-Kathmandu', d)).toEqual(['pokhara', 'kathmandu']);
    expect(parsePairSlug('kathmandu-to-namche-bazaar', d)).toEqual(['kathmandu', 'namche-bazaar']);
    expect(parsePairSlug('namche-bazaar-to-kathmandu', d)).toEqual(['namche-bazaar', 'kathmandu']);
    for (const bad of ['kathmandu', 'kathmandu-to-', '-to-pokhara', 'kathmandu-to-kathmandu', 'kathmandu-to-atlantis', 'kathmandu-pokhara', '']) expect(parsePairSlug(bad, d), bad).toBeNull();
  });

  it('has one address, and only where there is something to say', () => {
    expect(pairPath('pokhara', 'kathmandu', d)).toBe('/distance/kathmandu-to-pokhara');
    expect(pairKind('kathmandu', 'pokhara', d)).toBe('road');
    // A hub and a town no road reaches: a page that says so.
    expect(pairKind('namche-bazaar', 'kathmandu', d)).toBe('no-road');
    expect(pairPath('namche-bazaar', 'kathmandu', d)).toBe('/distance/kathmandu-to-namche-bazaar');
    // Not held, or left out: no page.
    expect(pairPath('gorkha', 'bharatpur', d)).toBeNull();
    expect(pairPath('gorkha', 'namche-bazaar', d)).toBeNull();
    expect(pairPath('kathmandu', 'ilam', d)).toBeNull();
    expect(allPairPaths(d)).toEqual([
      '/distance/kathmandu-to-pokhara', '/distance/kathmandu-to-bharatpur', '/distance/kathmandu-to-namche-bazaar', '/distance/kathmandu-to-gorkha',
      '/distance/pokhara-to-bharatpur', '/distance/pokhara-to-namche-bazaar', '/distance/pokhara-to-gorkha',
    ]);
  });

  it('names the towns on the way in the order the traveller meets them', () => {
    const two = { ...d, via: { 'kathmandu--pokhara': ['bharatpur', 'gorkha'] } };
    expect(viaTowns('kathmandu', 'pokhara', two)).toEqual(['bharatpur', 'gorkha']);
    expect(viaTowns('pokhara', 'kathmandu', two)).toEqual(['gorkha', 'bharatpur']);
    expect(viaTowns('kathmandu', 'bharatpur', two)).toEqual([]);
  });

  it('has a line file exactly where it has a distance', () => {
    expect(roadLineFile('pokhara', 'kathmandu', d)).toBe('/map-assets/roads/kathmandu--pokhara.json');
    expect(roadLineFile('kathmandu', 'namche-bazaar', d)).toBeNull();
  });

  it('lists what is held from a town, nearest by road first', () => {
    expect(roadsFrom('kathmandu', d)).toEqual([{ slug: 'gorkha', km: 140 }, { slug: 'bharatpur', km: 146 }, { slug: 'pokhara', km: 200 }]);
    expect(roadsFrom('gorkha', d)).toEqual([{ slug: 'pokhara', km: 106 }, { slug: 'kathmandu', km: 140 }]);
    expect(roadsFrom('namche-bazaar', d)).toEqual([]);
  });
});

describe('the table as built', () => {
  const towns = new Set(nepalTowns().map((t) => t.slug));

  it('holds only towns we have pages for, and every hub is one', () => {
    for (const t of ROADS.towns) expect(towns.has(t), t).toBe(true);
    for (const h of ROADS.hubs) expect(ROADS.towns, h).toContain(h);
    expect(ROADS.towns).not.toContain('thamel'); // a part of Kathmandu, not a town to drive from
  });

  it('matches highway lengths that are widely published, to within 5%', () => {
    for (const [a, b, known] of [['kathmandu', 'pokhara', 200], ['kathmandu', 'bharatpur', 146], ['pokhara', 'butwal', 160]] as const) {
      const got = roadKm(a, b)!;
      expect(Math.abs(got - known) / known, `${a} to ${b}: ${got} km`).toBeLessThan(0.05);
    }
  });

  it('never has a road shorter than the straight line, or absurdly longer', () => {
    for (const [key, km] of Object.entries(ROADS.km)) {
      const [a, b] = key.split('--');
      const straight = straightKm(a, b)!;
      expect(km, key).toBeGreaterThanOrEqual(straight - 1);
      expect(km, key).toBeLessThan(Math.max(60, straight * 4));
    }
  });

  it('has every pair in its own order, a hub in each, a line file for each, and no distance to a town no road reaches', () => {
    for (const key of Object.keys(ROADS.km)) {
      const [a, b] = key.split('--');
      expect(orderPair(a, b), key).toEqual([a, b]);
      expect(ROADS.hubs.includes(a) || ROADS.hubs.includes(b), key).toBe(true);
      expect(Object.hasOwn(ROADS.noRoad, a) || Object.hasOwn(ROADS.noRoad, b), key).toBe(false);
      expect(existsSync(`public${roadLineFile(a, b)}`), key).toBe(true);
    }
    for (const [key, list] of Object.entries(ROADS.via)) {
      expect(Object.hasOwn(ROADS.km, key), key).toBe(true);
      for (const v of list) { expect(ROADS.towns, v).toContain(v); expect(key.split('--'), v).not.toContain(v); }
    }
  });

  it('gives no road distance to Lukla or Namche Bazaar, which no road reaches', () => {
    expect(Object.keys(ROADS.noRoad)).toEqual(expect.arrayContaining(['lukla', 'namche-bazaar']));
    expect(pairKind('kathmandu', 'lukla')).toBe('no-road');
  });

  it('answers a search for a road with its page', () => {
    expect(roadQuery('pokhara to kathmandu distance')?.href).toBe('/distance/kathmandu-to-pokhara');
    expect(roadQuery('how far is kathmandu to namche bazaar')?.href).toBe('/distance/kathmandu-to-namche-bazaar');
    expect(roadQuery('kathmandu')).toBeNull();
    expect(roadQuery('usd to npr')).toBeNull();
  });
});
