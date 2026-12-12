import { describe, expect, it } from 'vitest';
import { SIGHTS } from '@/lib/sights';
import { awayLine, sightsNear, sightsNearTown, townPathOf } from '@/lib/sights/near';
import { NEPAL_CITIES, cityCoords } from '@/lib/nepal-cities';
import type { Sight } from '@/lib/sights/rules';

const list: Sight[] = [
  { id: 'Q1', name: 'Far Temple', kind: 'temple', lat: 28.30, lon: 83.99, wiki: 'A' },            // ~10 km north
  { id: 'Q2', name: 'Near Lake', kind: 'lake', lat: 28.215, lon: 83.95, wiki: 'B' },               // ~3.5 km
  { id: 'Q3', name: 'Town Museum', kind: 'museum', lat: 28.2096, lon: 83.9856, wiki: 'C' },        // in the town
  { id: 'Q4', name: 'A Heritage Square', kind: 'square', lat: 28.25, lon: 83.99, wiki: 'D', heritage: 'zone' }, // ~4.5 km
  { id: 'Q5', name: 'Too Far', kind: 'cave', lat: 28.6, lon: 83.99, wiki: 'E' },                   // ~43 km
  { id: 'Q6', name: 'A Valley', kind: 'heritage', lat: 28.21, lon: 83.98, wiki: 'F', heritage: 'site', noPin: true },
];
const pokhara = { lat: 28.2096, lon: 83.9856 };

describe('sightsNear', () => {
  it('lists places within reach, World Heritage first, then nearest first, with whole kilometres', () => {
    const { items, more } = sightsNear(pokhara, list);
    expect(items.map((x) => [x.sight.name, x.km])).toEqual([['A Heritage Square', 5], ['Town Museum', 0], ['Near Lake', 4], ['Far Temple', 10]]);
    expect(more).toBe(0);
  });

  it('leaves out what is too far and what has no pin', () => {
    const names = sightsNear(pokhara, list).items.map((x) => x.sight.name);
    expect(names).not.toContain('Too Far');
    expect(names).not.toContain('A Valley');
  });

  it('keeps to a limit and says how many more there are', () => {
    const { items, more } = sightsNear(pokhara, list, { limit: 2 });
    expect(items).toHaveLength(2);
    expect(more).toBe(2);
    expect(sightsNear(pokhara, list, { km: 1 }).items.map((x) => x.sight.name)).toEqual(['Town Museum']);
  });

  it('is empty where there is nothing', () => {
    expect(sightsNear({ lat: 29.9, lon: 80.6 }, list)).toEqual({ items: [], more: 0 });
  });
});

describe('awayLine', () => {
  it('says "in the town" close in, and kilometres further out', () => {
    expect(awayLine(0)).toBe('in the town');
    expect(awayLine(2)).toBe('in the town');
    expect(awayLine(3)).toBe('about 3 km away');
    expect(awayLine(14)).toBe('about 14 km away');
  });
});

describe('with the real list', () => {
  it('finds what a visitor to Pokhara, Kathmandu and Janakpur would expect', () => {
    const names = (slug: string) => sightsNearTown(slug, { limit: 100 }).items.map((x) => x.sight.name);
    expect(names('pokhara')).toEqual(expect.arrayContaining(['Phewa Lake', 'Davis Falls', 'Tal Barahi Temple', 'International Mountain Museum']));
    expect(names('kathmandu')).toEqual(expect.arrayContaining(['Kathmandu Durbar Square', 'Swayambhunath', 'Pashupatinath Temple', 'Boudha Stupa']));
    expect(names('janakpur')).toContain('Janaki Mandir');
    // Kathmandu's heritage zones lead its list.
    expect(sightsNearTown('kathmandu').items.slice(0, 3).every((x) => x.sight.heritage)).toBe(true);
  });

  it('gives a town we do not place nothing, never an error', () => {
    expect(sightsNearTown('atlantis')).toEqual({ items: [], more: 0 });
    expect(sightsNearTown('doha')).toEqual({ items: [], more: 0 }); // a city abroad
  });

  it('never lists the same place twice, and every distance is within the radius', () => {
    for (const c of NEPAL_CITIES) {
      if (!cityCoords(c.slug)) continue;
      const { items } = sightsNearTown(c.slug, { limit: 200 });
      expect(new Set(items.map((x) => x.sight.id)).size, c.slug).toBe(items.length);
      for (const x of items) expect(x.km, `${c.slug} ${x.sight.name}`).toBeLessThanOrEqual(15);
    }
  });

  it('links a place to the page of the town it is near', () => {
    expect(townPathOf({ near: 'Pokhara' })).toBe('/city/pokhara');
    expect(townPathOf({ near: 'Namche Bazaar' })).toBe('/city/namche-bazaar');
    expect(townPathOf({})).toBeNull();
    expect(townPathOf({ near: 'Atlantis' })).toBeNull();
    for (const s of SIGHTS) if (s.near) expect(townPathOf(s), `${s.name}: ${s.near}`).not.toBeNull();
  });
});
