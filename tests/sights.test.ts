import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SIGHTS, SIGHTS_BUILT, heritageSites, sightsByGroup, sightsToGeoJSON, valleyZones } from '@/lib/sights';
import { GROUPS, KINDS, KIND_LABEL, groupOf, kindLine, nearLine, sightMapHref, wikipediaUrl, type Sight } from '@/lib/sights/rules';
import { pointInNepal } from '@/lib/open-data-extra';
import { decodeState } from '@/lib/map/hash';

describe('the sights file', () => {
  it('has a good number of places, each one once, with a known kind', () => {
    expect(SIGHTS.length).toBeGreaterThan(120);
    expect(new Set(SIGHTS.map((s) => s.id)).size).toBe(SIGHTS.length);
    expect(SIGHTS_BUILT).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const s of SIGHTS) {
      expect(KINDS, s.name).toContain(s.kind);
      expect(s.id, s.name).toMatch(/^Q\d+$/);
      expect(s.name.trim().length, s.id).toBeGreaterThan(1);
      expect(s.wiki.length, s.name).toBeGreaterThan(0);
      expect(s.wiki, s.name).not.toMatch(/[\s<>"]/);
    }
  });

  it('puts every one inside Nepal', () => {
    for (const s of SIGHTS) expect(pointInNepal(s.lon, s.lat), `${s.name} ${s.lat},${s.lon}`).toBe(true);
  });

  it('names a town only when it is near, with a whole number of kilometres', () => {
    for (const s of SIGHTS) {
      if (s.near == null) { expect(s.km, s.name).toBeUndefined(); continue; }
      expect(Number.isInteger(s.km), s.name).toBe(true);
      expect(s.km!, s.name).toBeLessThanOrEqual(20);
    }
  });

  it('has Nepal’s four World Heritage properties and the seven zones of the Kathmandu Valley one', () => {
    expect(heritageSites().map((s) => s.name).sort()).toEqual(['Chitwan National Park', 'Kathmandu Valley', 'Lumbini', 'Sagarmatha National Park']);
    expect(valleyZones()).toHaveLength(7);
    expect(valleyZones().map((s) => s.id).sort()).toEqual(['Q1062150', 'Q12946982', 'Q380384', 'Q4900869', 'Q6122177', 'Q7144236', 'Q889902']);
    expect(valleyZones().map((s) => s.name)).toEqual(expect.arrayContaining(['Kathmandu Durbar Square', 'Swayambhunath', 'Pashupatinath Temple', 'Changu Narayan Temple', 'Patan Durbar Square', 'Bhaktapur Durbar Square']));
    // The valley as a whole is listed but is not a place to stand: no pin.
    expect(SIGHTS.filter((s) => s.noPin).map((s) => s.name)).toEqual(['Kathmandu Valley']);
  });

  it('carries Nepali names in Devanagari and a few other names, never the name itself again', () => {
    expect(SIGHTS.filter((s) => s.ne).length).toBeGreaterThan(100);
    for (const s of SIGHTS) {
      if (s.ne) expect(s.ne, s.name).toMatch(/[\u0900-\u097F]/);
      for (const a of s.alt ?? []) expect(a.toLowerCase(), s.name).not.toBe(s.name.toLowerCase());
      expect((s.alt ?? []).length, s.name).toBeLessThanOrEqual(6);
    }
    expect(SIGHTS.find((s) => s.name === 'Boudha Stupa')!.alt).toContain('Boudhanath');
  });

  it('has the places anyone would look for, where they are', () => {
    const at = (name: string) => SIGHTS.find((s) => s.name === name)!;
    expect(at('Phewa Lake')).toMatchObject({ kind: 'lake', near: 'Pokhara' });
    expect(at('Phewa Lake').lat).toBeCloseTo(28.21, 1);
    expect(at('Rara Lake').lat).toBeCloseTo(29.53, 1);
    expect(at('Tengboche Monastery')).toMatchObject({ kind: 'monastery' });
    expect(at('Janaki Mandir')).toMatchObject({ kind: 'temple', near: 'Janakpur' });
    expect(at('Davis Falls')).toMatchObject({ kind: 'waterfall', near: 'Pokhara' });
    expect(at('Lumbini')).toMatchObject({ kind: 'heritage', heritage: 'site' });
    expect(at('Gosaikunda')).toMatchObject({ kind: 'lake' });
    expect(at('Muktinath')).toMatchObject({ kind: 'temple' });
    expect(at('Dharahara')).toMatchObject({ kind: 'landmark', near: 'Kathmandu' });
    expect(at('Tal Barahi Temple').lat).toBeCloseTo(28.207, 2);
  });

  it('gives no two places the same name, and no park or whole site a distance from a town', () => {
    expect(new Set(SIGHTS.map((s) => s.name)).size).toBe(SIGHTS.length);
    for (const s of SIGHTS.filter((x) => x.kind === 'park' || x.kind === 'heritage')) expect(s.near, s.name).toBeUndefined();
  });

  it('has the hand corrections applied: the places checked against a second source, and none of the dropped', () => {
    const curation = JSON.parse(readFileSync(new URL('../scripts/map/sights-curation.json', import.meta.url), 'utf8')) as {
      fix: Record<string, { lat?: number; lon?: number; name?: string; why: string }>; drop: Record<string, string>; include: Record<string, { why: string }>;
    };
    const byId = new Map(SIGHTS.map((s) => [s.id, s]));
    for (const id of Object.keys(curation.drop)) expect(byId.has(id), id).toBe(false);
    for (const id of Object.keys(curation.include)) expect(byId.has(id), id).toBe(true);
    for (const [id, f] of Object.entries(curation.fix)) {
      expect(f.why.length, id).toBeGreaterThan(20);
      const s = byId.get(id)!;
      expect(s, id).toBeTruthy();
      if (f.lat != null) { expect(s.lat, id).toBeCloseTo(f.lat, 4); expect(s.lon, id).toBeCloseTo(f.lon!, 4); }
      if (f.name) expect(s.name, id).toBe(f.name);
    }
    // Swargadwari is in Pyuthan, not beside Gorkha: the mistake that started the corrections file.
    expect(byId.get('Q13187340')!.lon).toBeLessThan(83);
  });
});

describe('rules', () => {
  it('puts every kind in exactly one group, and has a name for each', () => {
    for (const k of KINDS) {
      expect(GROUPS.filter((g) => (g.kinds as readonly string[]).includes(k)), k).toHaveLength(1);
      expect(KIND_LABEL[k].length).toBeGreaterThan(2);
    }
    expect(groupOf('stupa')).toBe('sacred');
    expect(groupOf('museum')).toBe('built');
    expect(groupOf('waterfall')).toBe('water');
    expect(groupOf('park')).toBe('wild');
  });

  it('says what a place is, and its part in a World Heritage site', () => {
    expect(kindLine({ kind: 'lake' })).toBe('Lake or pond');
    expect(kindLine({ kind: 'stupa', heritage: 'zone' })).toBe('Stupa, part of the Kathmandu Valley World Heritage site');
    expect(kindLine({ kind: 'park', heritage: 'site' })).toBe('National park and World Heritage site');
    expect(kindLine({ kind: 'heritage', heritage: 'site' })).toBe('World Heritage site');
  });

  it('says how far the nearest town is', () => {
    expect(nearLine({ near: 'Pokhara', km: 3 })).toBe('3 km from Pokhara');
    expect(nearLine({ near: 'Pokhara', km: 2 })).toBe('in Pokhara');
    expect(nearLine({ near: 'Pokhara', km: 0 })).toBe('in Pokhara');
    expect(nearLine({})).toBeNull();
  });

  it('links to Wikipedia by title, safely', () => {
    expect(wikipediaUrl('Phewa_Lake')).toBe('https://en.wikipedia.org/wiki/Phewa_Lake');
    expect(wikipediaUrl('Ali Taal (Dadeldhura)')).toBe('https://en.wikipedia.org/wiki/Ali_Taal_(Dadeldhura)');
    expect(wikipediaUrl('A/B?c#d')).toBe('https://en.wikipedia.org/wiki/A%2FB%3Fc%23d');
    for (const s of SIGHTS) expect(wikipediaUrl(s.wiki), s.name).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\/[^\s?#]+$/);
  });

  it('opens the map on the place with the layer on, closer for a temple than a park', () => {
    const temple = decodeState(sightMapHref({ lat: 27.7105, lon: 85.34865, kind: 'temple' }).split('#')[1]);
    expect(temple).toMatchObject({ zoom: 15, lat: 27.7105, lon: 85.34865, overlays: ['sights'] });
    expect(decodeState(sightMapHref({ lat: 27.5, lon: 84.33, kind: 'park' }).split('#')[1]).zoom).toBe(10);
  });
});

describe('sightsByGroup', () => {
  it('gives each group its places by name; only the two whole heritage sites are left to their own section', () => {
    const groups = sightsByGroup();
    expect(groups.map((g) => g.key)).toEqual(GROUPS.map((g) => g.key));
    expect(groups.reduce((n, g) => n + g.sights.length, 0)).toBe(SIGHTS.length - 2);
    expect(groups.flatMap((g) => g.sights).some((s) => s.kind === 'heritage')).toBe(false);
    for (const g of groups) {
      expect(g.sights.length, g.key).toBeGreaterThan(0);
      expect(g.sights.map((s) => s.name)).toEqual([...g.sights.map((s) => s.name)].sort((a, b) => a.localeCompare(b, 'en')));
    }
  });
});

describe('sightsToGeoJSON', () => {
  const list: Sight[] = [
    { id: 'Q1', name: 'A temple', kind: 'temple', lat: 27.7, lon: 85.3, wiki: 'A_temple', near: 'Kathmandu', km: 2 },
    { id: 'Q2', name: 'A stupa', kind: 'stupa', lat: 27.72, lon: 85.36, wiki: 'A_stupa', heritage: 'zone' },
    { id: 'Q3', name: 'The valley', kind: 'heritage', lat: 27.7, lon: 85.3, wiki: 'Valley', heritage: 'site', noPin: true },
    { id: 'Q4', name: 'A cave', kind: 'cave', lat: 28.9, lon: 83.9, wiki: 'A_cave', rough: true },
  ];

  it('makes a pin for each place that has one, with what the card needs', () => {
    const fc = sightsToGeoJSON({ sights: list });
    expect(fc.features.map((f) => f.properties!.name)).toEqual(['A temple', 'A stupa', 'A cave']);
    expect(fc.features[0]).toMatchObject({ geometry: { type: 'Point', coordinates: [85.3, 27.7] }, properties: { id: 'Q1', ne: '', group: 'sacred', what: 'Temple', near: 'in Kathmandu', wiki: 'A_temple', heritage: 0, rough: 0 } });
    expect(fc.features[1].properties).toMatchObject({ heritage: 1, what: 'Stupa, part of the Kathmandu Valley World Heritage site' });
    expect(fc.features[2].properties).toMatchObject({ group: 'wild', rough: 1 });
  });

  it('ignores anything that is not a sight', () => {
    expect(sightsToGeoJSON(null).features).toEqual([]);
    expect(sightsToGeoJSON({ sights: [null, { name: 'x' }, { ...list[0], lat: 'north' }, { ...list[0], kind: 'castle' }] }).features).toEqual([]);
  });
});
