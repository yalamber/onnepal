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

import { readFileSync } from 'node:fs';
import { decodePolyline } from '@/lib/map/hash';
import { haversineMeters } from '@/lib/map/geo';
import { NEPAL_OUTLINE } from '@/lib/map/nepal-outline';
import { cityCoords } from '@/lib/nepal-cities';
import { leftOut, roadlessOf, viaSample } from '@/lib/distances';

const inNepal = ([x, y]: [number, number]) => {
  let inside = false;
  for (let i = 0, j = NEPAL_OUTLINE.length - 1; i < NEPAL_OUTLINE.length; j = i++) {
    const [xi, yi] = NEPAL_OUTLINE[i];
    const [xj, yj] = NEPAL_OUTLINE[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

describe('every road line as stored', () => {
  it('starts and ends at its towns, has about the length its figure says, and stays in Nepal', () => {
    for (const [key, km] of Object.entries(ROADS.km)) {
      const [a, b] = key.split('--');
      const line = decodePolyline((JSON.parse(readFileSync(`public/map-assets/roads/${key}.json`, 'utf8')) as { line: string }).line);
      const pa = cityCoords(a)!;
      const pb = cityCoords(b)!;
      expect(haversineMeters(line[0], [pa.lon, pa.lat]), `${key} start`).toBeLessThan(1000);
      expect(haversineMeters(line[line.length - 1], [pb.lon, pb.lat]), `${key} end`).toBeLessThan(1000);
      let m = 0;
      for (let i = 1; i < line.length; i++) m += haversineMeters(line[i - 1], line[i]);
      // The line's bends are smoothed a little, so it comes out a few per cent short, never long; the figure is rounded to the kilometre.
      expect(m / 1000, key).toBeGreaterThan(km * 0.92 - 0.5);
      expect(m / 1000, key).toBeLessThan(km * 1.02 + 0.5);
      // The outline is simplified to about 400 m: a road along the border may graze it. Every fourth point is enough to catch a road through India.
      let out = 0;
      let seen = 0;
      for (let i = 0; i < line.length; i += 4) { seen++; if (!inNepal(line[i] as [number, number])) out++; }
      expect(out / seen, key).toBeLessThan(0.02);
    }
  }, 30_000);

  it('names a town as on the way only where its own road distance agrees with the line', () => {
    for (const [key, list] of Object.entries(ROADS.via)) {
      const [a, b] = key.split('--');
      for (const v of list) {
        const legs = [roadKm(a, v), roadKm(v, b)];
        if (legs.every((x) => x != null)) expect(legs[0]! + legs[1]! - ROADS.km[key], `${key} by ${v}`).toBeLessThanOrEqual(8);
      }
    }
    // Up a side road, or across a river from the road: never "on the way".
    const named = new Set(Object.values(ROADS.via).flat());
    expect(named.has('bandipur')).toBe(false);
    expect(named.has('baglung')).toBe(false);
  });
});

describe('pairs left out or with no road', () => {
  it('have no figure, and only a pair with a hub and a town no road reaches has a page', () => {
    for (const key of Object.keys(ROADS.skipped)) {
      const [a, b] = key.split('--');
      expect(leftOut(a, b), key).toBe(true);
      expect(roadKm(a, b), key).toBeNull();
      expect(pairPath(a, b), key).toBeNull();
    }
    expect(roadlessOf('kathmandu', 'lukla')).toBe('lukla');
    expect(roadlessOf('kathmandu', 'pokhara')).toBeNull();
  });

  it('round-trips every page address, and keeps pages without a figure out of the sitemap list', () => {
    for (const path of allPairPaths()) {
      const pair = parsePairSlug(path.replace('/distance/', ''))!;
      expect(pairPath(pair[0], pair[1]), path).toBe(path);
    }
    const road = allPairPaths(undefined, { roadOnly: true });
    expect(road.length).toBe(Object.keys(ROADS.km).length);
    expect(road).not.toContain('/distance/kathmandu-to-lukla');
  });
});

describe('words', () => {
  it('picks towns on the way spread along it', () => {
    expect(viaSample(['a', 'b'])).toEqual(['a', 'b']);
    expect(viaSample(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])).toEqual(['a', 'e', 'h']);
  });

  it('answers the ways people ask, and not questions that are about something else', () => {
    expect(roadQuery('distance between kathmandu and pokhara')?.href).toBe('/distance/kathmandu-to-pokhara');
    expect(roadQuery('how far is pokhara from kathmandu')?.href).toBe('/distance/kathmandu-to-pokhara');
    expect(roadQuery('gorkha to ilam distance')?.href).toBe('/distance');
    for (const q of ['kathmandu to pokhara flight', 'pokhara to kathmandu bus', 'tatopani', 'how far is lumbini', 'gorkha to ilam']) expect(roadQuery(q), q).toBeNull();
  });
});
