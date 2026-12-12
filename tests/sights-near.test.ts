import { describe, expect, it } from 'vitest';
import { SIGHTS } from '@/lib/sights';
import { NEAR_KM, awayLine, placesInWords, sightsNear, sightsNearTown, townPathOf } from '@/lib/sights/near';
import { NEPAL_CITIES, cityCoords, nepalTownCoords } from '@/lib/nepal-cities';
import { OVERLAYS } from '@/lib/map/overlays';
import type { Sight } from '@/lib/sights/rules';

const list: Sight[] = [
  { id: 'Q1', name: 'Far Temple', kind: 'temple', lat: 28.30, lon: 83.99, wiki: 'A' },            // ~10 km north
  { id: 'Q2', name: 'Near Lake', kind: 'lake', lat: 28.215, lon: 83.95, wiki: 'B' },               // ~3.5 km
  { id: 'Q3', name: 'Town Museum', kind: 'museum', lat: 28.2096, lon: 83.9856, wiki: 'C' },        // at the centre
  { id: 'Q4', name: 'A Heritage Square', kind: 'square', lat: 28.235, lon: 83.99, wiki: 'D', heritage: 'zone' }, // ~2.9 km
  { id: 'Q5', name: 'Too Far', kind: 'cave', lat: 28.6, lon: 83.99, wiki: 'E' },                   // ~43 km
  { id: 'Q6', name: 'A Valley', kind: 'heritage', lat: 28.21, lon: 83.98, wiki: 'F', heritage: 'site', noPin: true },
  { id: 'Q7', name: 'Distant Heritage Stupa', kind: 'stupa', lat: 28.33, lon: 83.99, wiki: 'G', heritage: 'zone' }, // ~13 km
];
const pokhara = { lat: 28.2096, lon: 83.9856 };

describe('sightsNear', () => {
  it('leads with World Heritage that is close by, then goes by distance: a far one waits its turn', () => {
    const { items, rest } = sightsNear(pokhara, list);
    expect(items.map((x) => x.sight.name)).toEqual(['A Heritage Square', 'Town Museum', 'Near Lake', 'Far Temple', 'Distant Heritage Stupa']);
    expect(rest).toEqual([]);
  });

  it('carries the exact distance and a rounded one', () => {
    const { items } = sightsNear(pokhara, list);
    const lake = items.find((x) => x.sight.name === 'Near Lake')!;
    expect(lake.km).toBe(4);
    expect(lake.exact).toBeGreaterThan(3.4);
    expect(lake.exact).toBeLessThan(3.7);
  });

  it('leaves out what is too far and what has no pin', () => {
    const names = sightsNear(pokhara, list).items.map((x) => x.sight.name);
    expect(names).not.toContain('Too Far');
    expect(names).not.toContain('A Valley');
  });

  it('keeps to a limit and hands back the rest, in the same order', () => {
    const { items, rest } = sightsNear(pokhara, list, { limit: 2 });
    expect(items.map((x) => x.sight.name)).toEqual(['A Heritage Square', 'Town Museum']);
    expect(rest.map((x) => x.sight.name)).toEqual(['Near Lake', 'Far Temple', 'Distant Heritage Stupa']);
    expect(sightsNear(pokhara, list, { km: 1 }).items.map((x) => x.sight.name)).toEqual(['Town Museum']);
  });

  it('is empty where there is nothing', () => {
    expect(sightsNear({ lat: 29.9, lon: 80.6 }, list)).toEqual({ items: [], rest: [] });
  });
});

describe('awayLine', () => {
  it('goes by the exact distance, and never calls a place "in the town"', () => {
    expect(awayLine({ kind: 'temple' }, 0.07)).toBe('less than 1 km away');
    expect(awayLine({ kind: 'temple' }, 0.99)).toBe('less than 1 km away');
    expect(awayLine({ kind: 'temple' }, 1.0)).toBe('about 1 km away');
    expect(awayLine({ kind: 'temple' }, 2.39)).toBe('about 2 km away'); // across the river is not "in the town"
    expect(awayLine({ kind: 'temple' }, 14.6)).toBe('about 15 km away');
  });

  it('gives no distance for an area: a park or a whole heritage site', () => {
    expect(awayLine({ kind: 'park' }, 9.6)).toBeNull();
    expect(awayLine({ kind: 'heritage' }, 0.5)).toBeNull();
  });
});

describe('placesInWords', () => {
  it('lists names for a sentence, without the qualifier some titles carry', () => {
    expect(placesInWords(['Lumbini', 'Maya Devi Temple, Lumbini', 'World Peace Pagoda, Lumbini'])).toBe('Lumbini, Maya Devi Temple, World Peace Pagoda');
    expect(placesInWords(['Rajdevi Temple (Gaur)', 'Milarepa Cave, Gandaki'])).toBe('Rajdevi Temple, Milarepa Cave');
    expect(placesInWords(['Bhadrakali Temple, Kathmandu', 'Bhadrakali Temple'])).toBe('Bhadrakali Temple'); // the same name once
    expect(placesInWords([])).toBe('');
  });
});

describe('with the real list', () => {
  const names = (slug: string) => sightsNearTown(slug).items.map((x) => x.sight.name);

  it('finds what a visitor to Pokhara, Kathmandu and Janakpur would expect, without cutting the famous ones', () => {
    expect(names('pokhara')).toEqual(expect.arrayContaining(['Phewa Lake', 'Davis Falls', 'Tal Barahi Temple', 'International Mountain Museum', 'Mahendra Cave', 'Begnas Lake']));
    expect(names('kathmandu').slice(0, 4)).toEqual(['Kathmandu Durbar Square', 'Pashupatinath Temple', 'Swayambhunath', 'Boudha Stupa']);
    expect(names('kathmandu')).toContain('Dharahara');
    // More than fit: the rest are still named on the page, none dropped.
    const k = sightsNearTown('kathmandu');
    expect(k.items).toHaveLength(20);
    expect(k.rest.map((x) => x.sight.name)).toEqual(expect.arrayContaining(['Kasthamandap', 'Budhanilkantha Temple', 'Dakshinkali Temple', 'Kopan Monastery']));
    expect(names('janakpur')).toContain('Janaki Mandir');
  });

  it('leads each valley town with its own heritage, not another town’s', () => {
    expect(names('bhaktapur')[0]).toBe('Bhaktapur Durbar Square');
    expect(names('bhaktapur').indexOf('Nyatapola Temple')).toBeLessThan(names('bhaktapur').indexOf('Swayambhunath') === -1 ? 99 : names('bhaktapur').indexOf('Swayambhunath'));
    expect(names('kirtipur')[0]).not.toBe('Bhaktapur Durbar Square');
    expect(names('kirtipur').slice(0, 3)).toContain('Bagh Bhairab Temple');
  });

  it('gives a town its national park where the park is what people come for, and no distance', () => {
    expect(names('bharatpur')[0]).toBe('Chitwan National Park');
    expect(names('lukla')[0]).toBe('Sagarmatha National Park');
    expect(names('namche-bazaar')[0]).toBe('Sagarmatha National Park');
    expect(names('namche-bazaar').filter((n) => n === 'Sagarmatha National Park')).toHaveLength(1);
  });

  it('gives nothing for a district-named entry, a city abroad or a town we do not have', () => {
    for (const slug of ['chitwan', 'mustang', 'palpa', 'dang', 'doha', 'atlantis']) expect(sightsNearTown(slug), slug).toEqual({ items: [], rest: [] });
  });

  it('never lists the same place twice, and every distance is within the radius', () => {
    for (const c of NEPAL_CITIES) {
      if (!cityCoords(c.slug)) continue;
      const { items, rest } = sightsNearTown(c.slug);
      const all = [...items, ...rest];
      expect(new Set(all.map((x) => x.sight.id)).size, c.slug).toBe(all.length);
      for (const x of all) if (x.sight.kind !== 'park') expect(x.exact, `${c.slug} ${x.sight.name}`).toBeLessThanOrEqual(NEAR_KM);
    }
  });

  it('links a place to the page of the town it is near, and that page lists it', () => {
    expect(townPathOf({ near: 'Pokhara' })).toBe('/city/pokhara');
    expect(townPathOf({ near: 'Namche Bazaar' })).toBe('/city/namche-bazaar');
    expect(townPathOf({})).toBeNull();
    expect(townPathOf({ near: 'Atlantis' })).toBeNull();
    for (const s of SIGHTS) {
      if (!s.near) continue;
      const path = townPathOf(s);
      expect(path, `${s.name}: ${s.near}`).not.toBeNull();
      const slug = path!.replace('/city/', '');
      expect(nepalTownCoords(s.near), s.near).not.toBeNull();
      const { items, rest } = sightsNearTown(slug);
      expect([...items, ...rest].some((x) => x.sight.id === s.id), `${s.name} is not on ${path}`).toBe(true);
    }
  });
});

describe('on the map', () => {
  it('draws the places to see above the hospitals and the everyday essentials, which crowd a town', () => {
    const keys = OVERLAYS.map((o) => o.key);
    for (const under of ['health', 'fuel', 'money', 'pharmacy', 'police', 'transport']) expect(keys.indexOf('sights'), under).toBeGreaterThan(keys.indexOf(under as never));
    expect(keys.indexOf('whatson')).toBeGreaterThan(keys.indexOf('sights'));
  });
});
