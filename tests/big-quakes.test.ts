import { describe, expect, test } from 'vitest';
import { OVERLAYS } from '@/lib/map/overlays';
import { decodeState } from '@/lib/map/hash';
import fixture from './fixtures/usgs-big-quakes.json';
import { BIG_QUAKES_NOTE, bigQuakesUrl, cleanPlace, parseBigQuakes, quakeDate, quakeTitle, quakeYear } from '@/lib/big-quakes';

describe('the large earthquakes since 1900', () => {
  const quakes = parseBigQuakes(fixture);
  test('the request: magnitude 6 and above since 1900, in the same box as the recent list', () => {
    const u = new URL(bigQuakesUrl());
    expect(u.origin + u.pathname).toBe('https://earthquake.usgs.gov/fdsnws/event/1/query');
    expect(Object.fromEntries(u.searchParams)).toEqual({ format: 'geojson', starttime: '1900-01-01', minmagnitude: '6', orderby: 'time', minlatitude: '26.3', maxlatitude: '30.5', minlongitude: '80', maxlongitude: '88.3' });
  });
  test('largest first, each with the day it struck in Nepal, even before 1970', () => {
    expect(quakes.map((q) => [q.mag, quakeYear(q.timeMs)])).toEqual([[8, 1934], [7.8, 2015], [6.9, 2011], [6.9, 1988], [6.87, 1936], [6.3, 2015], [6.3, 1958]]);
    expect(quakeDate(quakes[0].timeMs)).toBe('15 January 1934');
    expect(quakeDate(quakes[1].timeMs)).toBe('25 April 2015');
  });
  test('those with a name in general use carry it; the rest say where', () => {
    expect(quakes.slice(0, 4).map(quakeTitle)).toEqual(['Bihar–Nepal earthquake', 'Gorkha earthquake', 'Sikkim earthquake', 'Udayapur earthquake']);
    // The catalogue's own title for a famous one is a name, not a place.
    expect(quakes[0].place).toBeNull();
    expect(parseBigQuakes({ features: [{ id: 'us6000pi9x', properties: { mag: 7.1, time: 1, place: '2025 Southern Tibetan Plateau Earthquake', type: 'earthquake' }, geometry: { coordinates: [87.4, 28.6, 10] } }] })[0]).toMatchObject({ name: 'Southern Tibetan Plateau earthquake', place: null });
    expect(quakeTitle(quakes[4])).toBe('28 km WNW of Baglung, Nepal');
  });
  test('each says which catalogue it is from, and links the catalogue\'s own page by its id', () => {
    expect(quakes.map((q) => q.source)).toEqual(['isc-gem', 'usgs', 'usgs', 'usgs', 'isc-gem', 'usgs', 'isc-gem']);
    expect(quakes[0].url).toBe('https://earthquake.usgs.gov/earthquakes/eventpage/iscgem904745');
    expect(quakes.every((q) => q.url.startsWith('https://earthquake.usgs.gov/earthquakes/eventpage/'))).toBe(true);
  });
  test('place names that lost their accents in the catalogue are mended, not shown with question marks', () => {
    expect(cleanPlace('42 km SSE of Kod?ri??, Nepal')).toBe('42 km SSE of Kodari, Nepal');
    expect(cleanPlace('37 km ESE of Dārchulā, Nepal')).toBe('37 km ESE of Darchula, Nepal');
    expect(cleanPlace('12 km N of S?mewhere, India')).toBe('India'); // one we have not met: the country, not the damage
    expect(cleanPlace('S?mewhere')).toBe('Nepal region');
    expect(cleanPlace(null)).toBe('Nepal region');
    expect(quakes.some((q) => q.place?.includes('?'))).toBe(false);
  });
  test('what is not a plain record of an earthquake is left out', () => {
    const f = (over: Record<string, unknown>, id: unknown = 'us1') => ({ id, properties: { mag: 6.5, time: 0, place: 'Nepal', type: 'earthquake', ...over }, geometry: { coordinates: [85, 28, 10] } });
    expect(parseBigQuakes({ features: [f({}), f({ mag: 5.9 }, 'us2'), f({ type: 'explosion' }, 'us3'), f({ mag: null }, 'us4'), f({}, 'bad/../id'), f({}, 'x"y'), f({}, 7), { id: 'us5', properties: { mag: 7, time: 1 } }] }).map((q) => q.id)).toEqual(['us1']);
    // The catalogue's "official" records carry an underscore in their id: they are kept.
    expect(parseBigQuakes({ features: [f({}, 'official20150425061125950_8')] })[0].url).toBe('https://earthquake.usgs.gov/earthquakes/eventpage/official20150425061125950_8');
    expect(parseBigQuakes(null)).toEqual([]);
    expect(parseBigQuakes({ features: 'x' })).toEqual([]);
  });
});

describe('the large-earthquake layer on the map', () => {
  const o = OVERLAYS.find((x) => x.key === 'bigquakes')!;
  const envelope = { data: { quakes: [], largest: { quakes: parseBigQuakes(fixture) } } };
  const fc = o.live!.toGeoJSON(envelope, Date.now());
  test('one point each, labelled with size and year', () => {
    expect(fc.features).toHaveLength(7);
    expect(fc.features[0].properties).toMatchObject({ id: 'iscgem904745', mag: 8, mag_label: '8.0 · 1934', title: 'Bihar–Nepal earthquake', source: 'isc-gem' });
    expect(decodeState('#o=bigquakes').overlays).toEqual(['bigquakes']);
  });
  test('the popup names the catalogue and links its page; nothing about deaths or damage', () => {
    const p = o.popup(fc.features[0].properties as Record<string, unknown>);
    expect(p.title).toBe('M8.0 Bihar–Nepal earthquake');
    // No "where" made from a title, and no depth for an old event (often an assumed value).
    expect(p.rows).toEqual([['When', '15 January 1934'], ['Catalogue', 'ISC-GEM (CC BY-SA 3.0), through USGS']]);
    expect(p.link).toEqual({ href: 'https://earthquake.usgs.gov/earthquakes/eventpage/iscgem904745', label: 'USGS event page' });
    const gorkha = o.popup(fc.features[1].properties as Record<string, unknown>);
    expect(gorkha.title).toBe('M7.8 Gorkha earthquake');
    expect(gorkha.rows).toEqual([['When', '25 April 2015'], ['Where', '67 km NNE of Bharatpur, Nepal'], ['Depth', '8 km'], ['Catalogue', 'USGS']]);
    expect(o.live!.credit).toContain('CC BY-SA 3.0');
    expect(o.live!.credit).toContain('International Seismological Centre');
    expect(o.legend).not.toMatch(/every/i);
    expect(BIG_QUAKES_NOTE).toMatch(/not complete for the early decades/);
  });
  test('an answer without the list, or with a doctored id, draws nothing', () => {
    expect(o.live!.toGeoJSON({ data: { quakes: [] } }, 0).features).toEqual([]);
    expect(o.live!.toGeoJSON({ data: { largest: { quakes: [{ id: 'x"onmouseover', mag: 7, timeMs: 1, lat: 28, lon: 85 }] } } }, 0).features).toEqual([]);
    expect(o.live!.toGeoJSON(null, 0).features).toEqual([]);
  });
});
