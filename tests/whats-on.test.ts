import { describe, expect, it } from 'vitest';
import { FESTIVALS } from '@/lib/festivals';
import { FESTIVAL_PLACES, festivalPlaces } from '@/lib/festival-places';
import { addDays, buildWhatsOn, whatsOnToGeoJSON, whenLabel, type WhatsOnEntry } from '@/lib/whats-on';
import { NEPAL_BOUNDS } from '@/lib/map/hash';

const festivals = [
  { slug: 'past', name: 'Past', nepaliName: 'क', date: '2026-11-01', endDate: '2026-11-03' },
  { slug: 'on-now', name: 'On now', nepaliName: 'ख', date: '2026-12-10', endDate: '2026-12-14' },
  { slug: 'soon', name: 'Soon', nepaliName: 'ग', date: '2026-12-30' },
  { slug: 'nowhere', name: 'Countrywide', nepaliName: 'घ', date: '2027-01-15' },
  { slug: 'far', name: 'Far off', nepaliName: 'ङ', date: '2027-06-01' },
];
const places = {
  'on-now': [{ name: 'Tundikhel, Kathmandu', lat: 27.702, lon: 85.3152, wikidata: 'Q1' }],
  soon: [
    { name: 'Tundikhel, Kathmandu', lat: 27.702, lon: 85.3152, wikidata: 'Q1' },
    { name: 'Boudhanath', lat: 27.7214, lon: 85.3619, wikidata: 'Q2' },
  ],
  past: [{ name: 'Devghat', lat: 27.739, lon: 84.425, wikidata: 'Q3' }],
};
const event = (o: Partial<{ id: string; title: string; startDate: string; endDate: string | null; city: string | null; venue: string | null; status: string }>) => ({
  id: 'e1', title: 'Street festival', startDate: '2026-12-18', endDate: '2026-12-20', city: 'Pokhara', venue: 'Lakeside', status: 'upcoming', ...o,
});
const town = (name: string) => (name.trim().toLowerCase() === 'pokhara' ? { name: 'Pokhara', lat: 28.2096, lon: 83.9856 } : name === 'Kathmandu' ? { name: 'Kathmandu', lat: 27.7172, lon: 85.324 } : null);

const build = (events = [event({})], days = 90, behind: string[] = []) =>
  buildWhatsOn({ today: '2026-12-12', days, festivals, places, events, townCoords: town, behind: new Set(behind) });

describe('addDays', () => {
  it('steps over month and year ends', () => {
    expect(addDays('2026-12-12', 90)).toBe('2027-03-12');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('buildWhatsOn', () => {
  it('keeps what is on now or starts within the window, soonest first', () => {
    expect(build().map((e) => e.id)).toEqual(['on-now', 'e1', 'soon', 'nowhere']);
  });

  it('gives a festival its places and a page', () => {
    const soon = build().find((e) => e.id === 'soon')!;
    expect(soon).toMatchObject({ kind: 'festival', title: 'Soon', nepaliTitle: 'ग', start: '2026-12-30', end: '2026-12-30', href: '/festival/soon' });
    expect(soon.places.map((p) => p.name)).toEqual(['Tundikhel, Kathmandu', 'Boudhanath']);
    expect(soon.places.every((p) => p.pin === 'site')).toBe(true);
  });

  it('lists a festival with no single place, without a pin', () => {
    expect(build().find((e) => e.id === 'nowhere')!.places).toEqual([]);
  });

  it('puts an event at its town, and says the pin is the town', () => {
    const e = build().find((x) => x.id === 'e1')!;
    expect(e).toMatchObject({ kind: 'event', href: '/events/e1', start: '2026-12-18', end: '2026-12-20', city: 'Pokhara', venue: 'Lakeside' });
    expect(e.places).toEqual([{ name: 'Pokhara', lat: 28.2096, lon: 83.9856, pin: 'town' }]);
  });

  it('names the town the way we list it, however it was stored', () => {
    const e = build([event({ city: ' pokhara ' })]).find((x) => x.kind === 'event')!;
    expect(e.places[0].name).toBe('Pokhara');
    expect(e.city).toBe('pokhara');
  });

  it('keeps an event one more day only in a city where it is still yesterday', () => {
    const list = [
      event({ id: 'dallas', city: 'Dallas', startDate: '2026-12-11', endDate: null }),
      event({ id: 'dallas-old', city: 'Dallas', startDate: '2026-12-10', endDate: null }),
      event({ id: 'sydney', city: 'Sydney', startDate: '2026-12-11', endDate: null }),   // ahead of Nepal: over
      event({ id: 'chitwan', city: 'Chitwan', startDate: '2026-12-11', endDate: null }), // a district in Nepal: over
      event({ id: 'nowhere', city: null, startDate: '2026-12-11', endDate: null }),
      event({ id: 'pokhara-old', city: 'Pokhara', startDate: '2026-12-11', endDate: null }),
    ];
    const ids = (behind: string[]) => build(list, 90, behind).filter((x) => x.kind === 'event').map((x) => x.id);
    expect(ids(['Dallas'])).toEqual(['dallas']);
    expect(ids([])).toEqual([]); // Dallas's own midnight has passed too
  });

  it('goes by the dates, not the status, to drop events that are over', () => {
    const ids = build([event({ id: 'old', startDate: '2026-10-10', endDate: null }), event({ id: 'ended', startDate: '2026-12-01', endDate: '2026-12-11' })]).map((e) => e.id);
    expect(ids).not.toContain('old');
    expect(ids).not.toContain('ended');
  });

  it('keeps an event that ends today and one that started earlier and is still on', () => {
    const ids = build([event({ id: 'last-day', startDate: '2026-12-10', endDate: '2026-12-12' }), event({ id: 'one-day', startDate: '2026-12-12', endDate: null })]).map((e) => e.id);
    expect(ids).toEqual(expect.arrayContaining(['last-day', 'one-day']));
  });

  it('drops cancelled and completed events, and events past the window', () => {
    const ids = build([event({ id: 'c', status: 'cancelled' }), event({ id: 'd', status: 'completed' }), event({ id: 'late', startDate: '2027-06-01', endDate: null })]).map((e) => e.id);
    expect(ids.filter((id) => ['c', 'd', 'late'].includes(id))).toEqual([]);
  });

  it('keeps an event whose town we cannot place, without a pin', () => {
    const e = build([event({ id: 'm', city: 'Mustang' }), event({ id: 'n', city: null })]);
    expect(e.find((x) => x.id === 'm')!.places).toEqual([]);
    expect(e.find((x) => x.id === 'n')!.places).toEqual([]);
  });

  it('ignores dates that are not dates and an end before the start', () => {
    const ids = build([event({ id: 'bad', startDate: 'soon' }), event({ id: 'swap', startDate: '2026-12-20', endDate: '2026-12-18' })]).map((e) => e.id);
    expect(ids).not.toContain('bad');
    expect(build([event({ id: 'swap', startDate: '2026-12-20', endDate: '2026-12-18' })]).find((e) => e.id === 'swap')).toMatchObject({ start: '2026-12-20', end: '2026-12-20' });
    expect(ids).toContain('swap');
  });
});

describe('whenLabel', () => {
  it('says how far off a day is, with the date', () => {
    expect(whenLabel('2026-12-12', '2026-12-12', '2026-12-12')).toBe('Today');
    expect(whenLabel('2026-12-12', '2026-12-13', '2026-12-13')).toBe('Tomorrow, 13 Dec');
    expect(whenLabel('2026-12-12', '2026-12-30', '2026-12-30')).toBe('30 Dec, in 18 days');
    expect(whenLabel('2026-12-12', '2027-01-15', '2027-01-15')).toBe('15 Jan 2027, in 34 days');
  });

  it('gives the span of a longer one', () => {
    expect(whenLabel('2026-12-12', '2026-12-18', '2026-12-20')).toBe('18 to 20 Dec, in 6 days');
    expect(whenLabel('2026-12-12', '2026-12-30', '2027-01-02')).toBe('30 Dec to 2 Jan 2027, in 18 days');
    expect(whenLabel('2026-12-12', '2026-12-13', '2026-12-15')).toBe('Tomorrow, 13 to 15 Dec');
    expect(whenLabel('2026-12-30', '2026-12-31', '2027-01-01')).toBe('Tomorrow, 31 Dec to 1 Jan 2027');
  });

  it('says when it is on now and until when', () => {
    expect(whenLabel('2026-12-12', '2026-12-10', '2026-12-14')).toBe('On now, until 14 Dec');
    expect(whenLabel('2026-12-12', '2026-12-10', '2026-12-12')).toBe('On now, last day');
    expect(whenLabel('2026-12-12', '2026-12-12', '2026-12-14')).toBe('Starts today, until 14 Dec');
    // An event abroad is listed while it is still its last day there, though Nepal's date has moved on.
    expect(whenLabel('2026-12-12', '2026-12-11', '2026-12-11')).toBe('Last day: still 11 Dec there');
    expect(whenLabel('2027-01-01', '2026-12-30', '2026-12-31')).toBe('Last day: still 31 Dec 2026 there');
  });
});

describe('whatsOnToGeoJSON', () => {
  const envelope = (items: WhatsOnEntry[]) => ({ items });
  const now = Date.UTC(2026, 11, 12, 6); // 11:45 in Nepal on 12 Dec

  it('makes one pin per place, listing everything there soonest first', () => {
    const fc = whatsOnToGeoJSON(envelope(build()), now);
    const names = fc.features.map((f) => f.properties!.place);
    expect(names.sort()).toEqual(['Boudhanath', 'Pokhara', 'Tundikhel, Kathmandu']);
    const tundikhel = fc.features.find((f) => f.properties!.place === 'Tundikhel, Kathmandu')!;
    expect(tundikhel.geometry.coordinates).toEqual([85.3152, 27.702]);
    expect(tundikhel.properties).toMatchObject({ count: 2, label: 'On now +1', kind: 'festival', pin: 'site', now: 1 });
    expect(JSON.parse(tundikhel.properties!.items)).toEqual([
      { title: 'On now', when: 'On now, until 14 Dec', href: '/festival/on-now' },
      { title: 'Soon', when: '30 Dec, in 18 days', href: '/festival/soon' },
    ]);
  });

  it('labels a pin with one thing by its name, and marks an event pin as a town', () => {
    const fc = whatsOnToGeoJSON(envelope(build()), now);
    expect(fc.features.find((f) => f.properties!.place === 'Pokhara')!.properties).toMatchObject({ count: 1, label: 'Street festival', kind: 'event', pin: 'town', now: 0 });
  });

  it('writes only Latin letters on the map: a title in Devanagari is labelled by its place', () => {
    const fc = whatsOnToGeoJSON(envelope(build([event({ title: 'सडक महोत्सव' })])), now);
    const pokhara = fc.features.find((f) => f.properties!.place === 'Pokhara')!;
    expect(pokhara.properties!.label).toBe('Pokhara');
    expect(JSON.parse(pokhara.properties!.items)[0].title).toBe('सडक महोत्सव');
  });

  it('leaves out what has ended since the list was made, and anything malformed', () => {
    const later = Date.UTC(2026, 11, 15, 6);
    const fc = whatsOnToGeoJSON(envelope(build()), later);
    expect(fc.features.find((f) => f.properties!.place === 'Tundikhel, Kathmandu')!.properties).toMatchObject({ count: 1, label: 'Soon' });
    expect(whatsOnToGeoJSON({ items: [{ nope: true }, null, 'x'] }, now).features).toEqual([]);
    expect(whatsOnToGeoJSON(null, now).features).toEqual([]);
  });
});

describe('FESTIVAL_PLACES', () => {
  const slugs = new Set(FESTIVALS.map((f) => f.slug));

  it('names only festivals we have', () => {
    for (const slug of Object.keys(FESTIVAL_PLACES)) expect(slugs.has(slug), slug).toBe(true);
  });

  it('puts every place inside Nepal, with its Wikidata item', () => {
    const [[w, s], [e, n]] = NEPAL_BOUNDS;
    for (const [slug, list] of Object.entries(FESTIVAL_PLACES)) {
      expect(list.length, slug).toBeGreaterThan(0);
      for (const p of list) {
        expect(p.lon > w && p.lon < e && p.lat > s && p.lat < n, `${slug} ${p.name}`).toBe(true);
        expect(p.wikidata, p.name).toMatch(/^Q\d+$/);
        expect(p.name.trim()).toBe(p.name);
      }
    }
  });

  it('gives the same coordinates wherever a place is used twice', () => {
    const seen = new Map<string, string>();
    for (const p of Object.values(FESTIVAL_PLACES).flat()) {
      const at = `${p.lat},${p.lon}`;
      expect(seen.get(p.wikidata) ?? at, p.name).toBe(at);
      seen.set(p.wikidata, at);
    }
  });

  it('reads back by slug', () => {
    expect(festivalPlaces('ghode-jatra').map((p) => p.name)).toEqual(['Tundikhel, Kathmandu']);
    expect(festivalPlaces('dashain')).toEqual([]);
    expect(festivalPlaces('toString')).toEqual([]);
  });

  it('turns the layer on in a map link only when the festival is in it', async () => {
    const { mapLinkFor } = await import('@/lib/festival-places');
    const p = { lat: 27.702, lon: 85.3152 };
    expect(mapLinkFor(p, true)).toBe('/map#map=15/27.70200/85.31520/0/0&b=streets&o=whatson');
    expect(mapLinkFor(p, false)).toBe('/map#map=15/27.70200/85.31520/0/0&b=streets');
  });

  it('says whether a festival is within what the layer shows', async () => {
    const { inWhatsOnWindow } = await import('@/lib/whats-on');
    expect(inWhatsOnWindow('2026-12-12', '2026-12-30', '2026-12-30')).toBe(true);
    expect(inWhatsOnWindow('2026-12-12', '2026-12-10', '2026-12-12')).toBe(true);
    expect(inWhatsOnWindow('2026-12-12', '2027-03-12', '2027-03-12')).toBe(true);  // day 90
    expect(inWhatsOnWindow('2026-12-12', '2027-03-13', '2027-03-13')).toBe(false);
    expect(inWhatsOnWindow('2026-12-12', '2026-12-01', '2026-12-11')).toBe(false);
  });
});

describe('nepalTownCoords', () => {
  it('finds a town by its name however it is typed', async () => {
    const { nepalTownCoords, cityCoords } = await import('@/lib/nepal-cities');
    expect(nepalTownCoords('Pokhara')).toEqual({ name: 'Pokhara', ...cityCoords('pokhara') });
    expect(nepalTownCoords('  pokhara ')).toEqual({ name: 'Pokhara', ...cityCoords('pokhara') });
    expect(nepalTownCoords('NAMCHE BAZAAR')).toEqual({ name: 'Namche Bazaar', ...cityCoords('namche-bazaar') });
    expect(nepalTownCoords('namche-bazaar')?.name).toBe('Namche Bazaar');
    // A district is not a town: an event "in Mustang" may be in Jomsom, Muktinath or Lo Manthang.
    for (const district of ['Mustang', 'Chitwan', 'Solukhumbu', 'Manang', 'Palpa', 'Kapilvastu', 'Dang', 'Bardiya']) expect(nepalTownCoords(district), district).toBeNull();
    expect(nepalTownCoords('Gorkha')?.name).toBe('Gorkha'); // a district and its own town
    expect(nepalTownCoords('Doha')).toBeNull(); // abroad: not on the map of Nepal
    expect(nepalTownCoords('Atlantis')).toBeNull();
    expect(nepalTownCoords('')).toBeNull();
    expect(nepalTownCoords('constructor')).toBeNull();
  });
});

describe('festival places against our own town table', () => {
  // A second source for each point: the towns were placed by hand, separately from Wikidata.
  const NEAR: Record<string, [town: string, km: number]> = {
    Q7852888: ['kathmandu', 4], Q6122177: ['kathmandu', 4], Q380384: ['kathmandu', 6], Q889902: ['kathmandu', 8],
    Q18344056: ['lalitpur', 3], Q7144236: ['lalitpur', 3],
    Q4900869: ['bhaktapur', 3], Q1513892: ['bhaktapur', 3],
    Q3161830: ['janakpur', 3], Q3426547: ['bharatpur', 12], Q9213: ['lumbini', 6],
  };
  const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
    const rad = Math.PI / 180;
    const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
    const y = (b.lat - a.lat) * rad;
    return Math.sqrt(x * x + y * y) * 6371;
  };

  it('finds each one near the town it is in', async () => {
    const { cityCoords } = await import('@/lib/nepal-cities');
    const places = new Map(Object.values(FESTIVAL_PLACES).flat().map((p) => [p.wikidata, p]));
    for (const [id, p] of places) {
      if (id === 'Q2565308') {
        // Gosaikunda lake: no town; it lies in Rasuwa, north of Kathmandu, at about 28.08°N 85.41°E.
        expect(p.lat).toBeGreaterThan(28.05); expect(p.lat).toBeLessThan(28.12);
        expect(p.lon).toBeGreaterThan(85.38); expect(p.lon).toBeLessThan(85.45);
        continue;
      }
      expect(NEAR[id], `${p.name}: add it to NEAR`).toBeTruthy();
      const [town, limit] = NEAR[id];
      const at = cityCoords(town)!;
      expect(km(p, at), `${p.name} from ${town}`).toBeLessThan(limit);
    }
  });
});

describe('citiesBehindNepal', () => {
  it('names the cities abroad where the date is still the day before Nepal’s', async () => {
    const { citiesBehindNepal } = await import('@/lib/nepal-cities');
    // 00:30 on 12 Dec in Nepal is 18:45 UTC on the 11th: still the 11th everywhere west of Nepal.
    const justAfterMidnight = citiesBehindNepal(new Date('2026-12-11T18:45:00Z'));
    expect(justAfterMidnight).toEqual(expect.arrayContaining(['Dallas', 'London', 'Doha', 'Dubai']));
    expect(justAfterMidnight).not.toContain('Sydney');
    expect(justAfterMidnight).not.toContain('Tokyo');
    // 10:45 in Nepal (05:00 UTC): the Gulf and Europe have caught up; in Dallas it is 11 pm on the 11th.
    const morning = citiesBehindNepal(new Date('2026-12-12T05:00:00Z'));
    expect(morning).toContain('Dallas');
    expect(morning).not.toContain('London');
    expect(morning).not.toContain('Doha');
    // 12:15 in Nepal (06:30 UTC): Dallas has passed its own midnight.
    expect(citiesBehindNepal(new Date('2026-12-12T06:30:00Z'))).not.toContain('Dallas');
    // 23:00 in Nepal (17:15 UTC): every city we list is on Nepal's date.
    expect(citiesBehindNepal(new Date('2026-12-12T17:15:00Z'))).toEqual([]);
  });
});
