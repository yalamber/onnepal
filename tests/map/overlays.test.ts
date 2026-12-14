import { describe, test, expect } from 'vitest';
import {
  OVERLAYS, overlayByLayerId, quakesToGeoJSON, firesToGeoJSON, airToGeoJSON, weatherToGeoJSON, adminPopup,
} from '@/lib/map/overlays';
import { OVERLAY_KEYS } from '@/lib/map/hash';

const NOW = Date.parse('2026-12-09T12:00:00Z');
const def = (key: string) => OVERLAYS.find((o) => o.key === key)!;

const quakeEnv = { data: { quakes: [
  { mag: 5.3, place: '67 km WNW of Mangan, India', timeMs: NOW - 3 * 86_400_000, depthKm: 10, url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us6000ud3i', id: 'us6000ud3i', lon: 87.9467, lat: 27.8328 },
  { mag: 4.1, place: '35 km SE of Dārchulā, Nepal', timeMs: NOW - 40 * 86_400_000, depthKm: 10.4, url: 'javascript:alert(1)', id: 'x', lon: 80.8, lat: 29.6 },
  { mag: 4.0, place: 'broken', timeMs: 1, id: 'y' },
] } };

const fireEnv = { data: { hotspots: [
  { lat: 27.12, lon: 84.94, timeMs: NOW - 2 * 3_600_000, frp: 0.52, confidence: 'nominal', night: true, near: { slug: 'birgunj', name: 'Birgunj', km: 14 } },
  { lat: 26.64, lon: 85.96, timeMs: NOW - 5 * 86_400_000, frp: 3.4, confidence: 'high', night: false, near: null },
] } };

const weatherEnv = { data: { places: [
  { slug: 'kathmandu', name: 'Kathmandu', lat: 27.7172, lon: 85.324, tempC: 8.3, weatherCode: 45, aqi: 171, pm25: 132.2, forecast: [{ day: '2026-12-09', code: 45, maxC: 18, minC: 6, rainPct: 0 }] },
  { slug: 'jumla', name: 'Jumla', lat: 29.27, lon: 82.18, tempC: null, weatherCode: null, aqi: null, pm25: null, forecast: [] },
] } };

describe('overlay catalogue', () => {
  test('every overlay key has exactly one definition, with layers and a legend', () => {
    expect(OVERLAYS.map((o) => o.key).sort()).toEqual([...OVERLAY_KEYS].sort());
    for (const o of OVERLAYS) {
      expect(o.layers.length, o.key).toBeGreaterThan(0);
      expect(o.legend, o.key).toBeTruthy();
      for (const l of o.layers) expect(l.id.startsWith(`ov-${o.key}-`), l.id).toBe(true);
      for (const id of o.clickLayers) expect(o.layers.some((l) => l.id === id), id).toBe(true);
    }
  });

  test('vector overlays read from the overlay tiles; live ones from their own source', () => {
    expect((def('treks').layers[0] as { source: string; 'source-layer': string })['source-layer']).toBe('treks');
    expect((def('quakes').layers[0] as { source: string }).source).toBe('live-quakes');
    expect(def('quakes').live?.slug).toBe('earthquakes');
    expect(def('air').live?.slug).toBe('weather');
    expect(def('provinces').live).toBeUndefined();
  });

  test('a clicked layer id leads back to its overlay', () => {
    expect(overlayByLayerId(def('peaks').clickLayers[0])?.key).toBe('peaks');
    expect(overlayByLayerId('roads_major')).toBeUndefined();
  });
});

describe('live data → GeoJSON', () => {
  test('earthquakes: one point each, entries without coordinates dropped', () => {
    const fc = quakesToGeoJSON(quakeEnv);
    expect(fc.features).toHaveLength(2);
    expect(fc.features[0].geometry).toEqual({ type: 'Point', coordinates: [87.9467, 27.8328] });
    expect(fc.features[0].properties).toMatchObject({ mag: 5.3, place: '67 km WNW of Mangan, India', depthKm: 10 });
  });

  test('fires: flat properties (tiles can’t carry nested objects) and a recent flag', () => {
    const fc = firesToGeoJSON(fireEnv, NOW);
    expect(fc.features.map((f) => f.properties)).toEqual([
      { timeMs: NOW - 2 * 3_600_000, frp: 0.52, night: true, recent: true, near_name: 'Birgunj', near_km: 14 },
      { timeMs: NOW - 5 * 86_400_000, frp: 3.4, night: false, recent: false, near_name: null, near_km: null },
    ]);
  });

  test('air: only places with an AQI, with its band', () => {
    const fc = airToGeoJSON(weatherEnv);
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].properties).toMatchObject({ name: 'Kathmandu', aqi: 171, pm25: 132.2, tone: 'bad', band: 'Unhealthy' });
  });

  test('weather: only places with a temperature, with a readable condition', () => {
    const fc = weatherToGeoJSON(weatherEnv);
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].properties).toMatchObject({ name: 'Kathmandu', tempC: 8.3, temp_label: '8°', condition: 'Fog', maxC: 18, minC: 6 });
  });

  test('a dataset that is down or empty yields no features, never an error', () => {
    const empties = [null, undefined, {}, { data: null }, { data: {} }, { data: { quakes: 'x', hotspots: 3, places: [] } }, 'oops'];
    for (const env of empties) {
      expect(quakesToGeoJSON(env).features).toEqual([]);
      expect(firesToGeoJSON(env, NOW).features).toEqual([]);
      expect(airToGeoJSON(env).features).toEqual([]);
      expect(weatherToGeoJSON(env).features).toEqual([]);
    }
  });
});

describe('popups', () => {
  test('peak', () => {
    expect(def('peaks').popup({ name: 'Sagarmatha', name_ne: 'सगरमाथा', ele: 8848.86 })).toEqual({
      title: 'Sagarmatha', subtitle: 'सगरमाथा', rows: [['Elevation', '8,849 m']],
    });
    expect(def('peaks').popup({ ele: 5000 }).title).toBe('Unnamed peak');
  });

  test('local level', () => {
    expect(def('locallevels').popup({ name: 'Byas', type: 'Rural Municipality', district: 'Darchula', province: 'Sudurpashchim' })).toEqual({
      title: 'Byas', rows: [['Type', 'Rural Municipality'], ['District', 'Darchula'], ['Province', 'Sudurpashchim']],
    });
  });

  test('trek', () => {
    const p = def('treks').popup({ name: 'Annapurna Circuit', length_km: 231.4 });
    expect(p.title).toBe('Annapurna Circuit');
    expect(p.rows).toContainEqual(['Length mapped', '231 km']);
  });

  test('earthquake links to its USGS page, but only a real https USGS link', () => {
    const [good, bad] = quakesToGeoJSON(quakeEnv).features.map((f) => def('quakes').popup(f.properties as Record<string, unknown>));
    expect(good.title).toBe('M5.3 earthquake');
    expect(good.rows[0]).toEqual(['Where', '67 km WNW of Mangan, India']);
    expect(good.link).toEqual({ href: 'https://earthquake.usgs.gov/earthquakes/eventpage/us6000ud3i', label: 'USGS event page' });
    expect(bad.link).toBeUndefined();
  });

  test('fire, air and weather point at their data pages', () => {
    const fire = def('fires').popup(firesToGeoJSON(fireEnv, NOW).features[0].properties as Record<string, unknown>);
    expect(fire.rows).toContainEqual(['Near', '14 km from Birgunj']);
    expect(fire.link?.href).toBe('/data/fires');
    const air = def('air').popup(airToGeoJSON(weatherEnv).features[0].properties as Record<string, unknown>);
    expect(air.rows).toContainEqual(['US AQI', '171 · Unhealthy']);
    expect(air.link?.href).toBe('/data/air');
    const wx = def('weather').popup(weatherToGeoJSON(weatherEnv).features[0].properties as Record<string, unknown>);
    expect(wx.rows).toContainEqual(['Now', '8° · Fog']);
    expect(wx.rows).toContainEqual(['Today', '18° / 6°']);
  });
});

describe('review fixes', () => {
  const here = { name: 'Byas', type: 'Rural Municipality', district: 'Darchula', province: 'Sudurpashchim' };

  test('clicking inside a district or province names it', () => {
    expect(adminPopup(here, ['districts', 'provinces'])).toEqual({ title: 'Darchula District', rows: [['Province', 'Sudurpashchim']] });
    expect(adminPopup(here, ['provinces'])).toEqual({ title: 'Sudurpashchim Province', rows: [] });
    expect(adminPopup(here, ['treks'])).toBeNull();
    expect(adminPopup({}, ['districts'])).toBeNull();
    expect(adminPopup(undefined, ['provinces'])).toBeNull();
  });

  test('every live overlay credits its source with a link', () => {
    for (const o of OVERLAYS.filter((x) => x.live)) {
      expect(o.live!.credit, o.key).toMatch(/<a href="https:\/\/[^"]+"/);
    }
    expect(def('quakes').live!.credit).toContain('USGS');
    expect(def('fires').live!.credit).toContain('NASA FIRMS');
    expect(def('air').live!.credit).toContain('Open-Meteo');
  });

  test('labels only ever draw the Latin label property', () => {
    for (const id of ['ov-health-label', 'ov-peaks-label', 'ov-treks-label']) {
      const layer = OVERLAYS.flatMap((o) => o.layers).find((l) => l.id === id)!;
      const json = JSON.stringify([layer.layout, (layer as { filter?: unknown }).filter]);
      expect(json, id).toContain('"label"');
      expect(json, id).not.toContain('["get","name"]');
    }
  });

  test('weather rows from an older snapshot without coordinates are placed by city', () => {
    const old = { data: { places: [{ slug: 'kathmandu', name: 'Kathmandu', tempC: 9, weatherCode: 0, aqi: 150, pm25: 60, forecast: [] }, { slug: 'nowhere', name: 'Nowhere', tempC: 1, aqi: 10 }] } };
    expect(airToGeoJSON(old).features.map((f) => f.geometry.coordinates)).toEqual([[85.324, 27.7172]]);
    expect(weatherToGeoJSON(old).features.map((f) => f.geometry.coordinates)).toEqual([[85.324, 27.7172]]);
  });
});

describe('trek popups', () => {
  const treks = OVERLAYS.find((o) => o.key === 'treks')!;
  test('a trek with a page links to its details and its GPX file', () => {
    const c = treks.popup!({ osm_id: 1328173, name: 'Manaslu Circuit', length_km: 146.8 });
    expect(c.links).toEqual([
      { href: '/treks/manaslu-circuit', label: 'Details' },
      { href: '/treks/manaslu-circuit.gpx', label: 'Download GPX', download: true },
    ]);
  });
  test('an unnamed leg of a longer trek is shown as that trek', () => {
    const c = treks.popup!({ osm_id: 20257596, length_km: 8.5 });
    expect(c.title).toBe('Everest Base Camp Trek');
    expect(c.links?.[0].href).toBe('/treks/everest-base-camp-trek');
  });
  test('a route without a page has no links', () => {
    expect(treks.popup!({ osm_id: 1, name: 'Somewhere' }).links).toBeUndefined();
  });
});

describe("what's on", () => {
  const whatson = OVERLAYS.find((o) => o.key === 'whatson')!;
  const items = (list: unknown) => ({ place: 'Tundikhel, Kathmandu', pin: 'site', items: JSON.stringify(list) });

  test('reads its own endpoint, not a dataset', () => {
    expect(whatson.live).toMatchObject({ slug: 'whats-on', url: '/api/whats-on' });
    for (const o of OVERLAYS.filter((x) => x.live && x.key !== 'whatson' && x.key !== 'sights' && x.key !== 'news' && x.key !== 'house')) expect(o.live!.url, o.key).toBeUndefined();
  });

  test('a pin lists what is on at its place, each a link to its page with its day beside it', () => {
    const out = whatson.popup(items([
      { title: 'Tamu Lhosar', when: '30 Dec, in 18 days', href: '/festival/tamu-lhosar' },
      { title: 'Sonam Lhosar', when: '7 Feb 2027, in 57 days', href: '/festival/sonam-lhosar' },
    ]));
    expect(out.title).toBe('Tundikhel, Kathmandu');
    expect(out.subtitle).toBeUndefined();
    expect(out.rows).toEqual([]);
    expect(out.list).toEqual([
      { label: 'Tamu Lhosar', text: '30 Dec, in 18 days', href: '/festival/tamu-lhosar' },
      { label: 'Sonam Lhosar', text: '7 Feb 2027, in 57 days', href: '/festival/sonam-lhosar' },
    ]);
    expect(out.links).toBeUndefined();
  });

  test('a town pin says it is the town, and a long list is cut with a way to the rest', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ title: `Event ${i + 1}`, when: 'Today', href: `/events/e${i + 1}` }));
    const out = whatson.popup({ place: 'Pokhara', pin: 'town', items: JSON.stringify(many) });
    expect(out.subtitle).toBe('Shown at the town centre, not at the venue');
    expect(out.list).toHaveLength(6);
    expect(out.link).toEqual({ href: '/events', label: '3 more on the events page' });
    expect(whatson.popup(items(many.slice(0, 6))).link).toBeUndefined();
  });

  test('links anywhere but our festival and event pages are dropped, and a broken list still names the place', () => {
    const out = whatson.popup(items([
      { title: 'Bad', when: 'Today', href: 'https://example.com/x' },
      { title: 'Worse', when: 'Today', href: 'javascript:alert(1)' },
      { title: 'Odd', when: 'Today', href: '/festival/../admin' },
      { title: 'Fine', when: 'Today', href: '/festival/holi' },
      { title: 5, when: 'Today', href: '/festival/holi' },
    ]));
    expect(out.list).toEqual([{ label: 'Fine', text: 'Today', href: '/festival/holi' }]);
    expect(whatson.popup({ place: 'Devghat', items: '{not json' })).toEqual({ title: 'Devghat', rows: [], list: [] });
    expect(whatson.popup({}).title).toBe("What's on");
  });

  test('is drawn above the air and weather dots, which sit on the same town centres', () => {
    const keys = OVERLAYS.map((o) => o.key);
    expect(keys.indexOf('whatson')).toBeGreaterThan(keys.indexOf('air'));
    expect(keys.indexOf('whatson')).toBeGreaterThan(keys.indexOf('weather'));
  });
});

describe('sights', () => {
  const sights = OVERLAYS.find((o) => o.key === 'sights')!;

  test('reads the sights list and credits Wikidata', () => {
    expect(sights.live).toMatchObject({ slug: 'sights', url: '/api/sights' });
    expect(sights.live!.credit).toContain('Wikidata');
  });

  test('a pin says what the place is, where, and links to its article', () => {
    expect(sights.popup({ name: 'Phewa Lake', what: 'Lake or pond', near: '3 km from Pokhara', wiki: 'Phewa_Lake', rough: 0, heritage: 0 })).toEqual({
      title: 'Phewa Lake',
      rows: [['What', 'Lake or pond'], ['Where', '3 km from Pokhara']],
      link: { href: 'https://en.wikipedia.org/wiki/Phewa_Lake', label: 'Wikipedia' },
    });
  });

  test('shows the Nepali name where there is one', () => {
    expect(sights.popup({ name: 'Phewa Lake', ne: 'फेवा ताल', what: 'Lake or pond', near: '', wiki: 'Phewa_Lake' }).subtitle).toBe('फेवा ताल');
    expect(sights.popup({ name: 'Phewa Lake', ne: '', what: 'Lake or pond', near: '', wiki: 'Phewa_Lake' }).subtitle).toBeUndefined();
  });

  test('says when the position is only approximate, and copes with a bare pin', () => {
    expect(sights.popup({ name: 'Mustang Caves', what: 'Cave', near: '', wiki: 'Mustang_Caves', rough: 1 }).rows).toEqual([['What', 'Cave'], ['Position', 'Approximate: given only to about a kilometre']]);
    expect(sights.popup({})).toEqual({ title: 'A place to see', rows: [] });
  });

  test('the World Heritage sites have their own layer: at every zoom, never thinned, drawn above the rest', () => {
    const ids = sights.layers.map((l) => l.id);
    expect(ids).toEqual(['ov-sights-icon', 'ov-sights-heritage']); // later is drawn on top
    const heritage = sights.layers[1] as { minzoom?: number; layout?: Record<string, unknown> };
    const rest = sights.layers[0] as { minzoom?: number; layout?: Record<string, unknown> };
    expect(heritage.minzoom).toBeUndefined();
    expect(heritage.layout!['icon-allow-overlap']).toBe(true);
    expect(rest.minzoom).toBe(8);
    // Each layer names its own pins, so a name cannot push its pin out.
    expect(heritage.layout!['text-optional']).toBe(true);
    expect(rest.layout!['text-optional']).toBe(true);
    expect(sights.clickLayers).toEqual(['ov-sights-heritage', 'ov-sights-icon']);
  });
});
