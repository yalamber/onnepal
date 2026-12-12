import { describe, expect, test } from 'vitest';
import fixture from '../fixtures/flood-two-rivers.json';
import { RIVER_POINTS, RIVER_BASINS } from '@/lib/rivers/points';
import { RIVER_NORMALS, normalsFor, riverRows } from '@/lib/rivers/rows';
import { OVERLAYS } from '@/lib/map/overlays';
import {
  asOf, dayAndMonth, formatFlow, isCurrent, outlook, parseRiverFlows, riverFlowsUrl, riverToday, summarise, usualOn, vsUsual, weekTrend,
  type RiverDay, type RiverForecastDay, type RiverNormal,
} from '@/lib/rivers';

const two = RIVER_POINTS.filter((p) => p.id === 'koshi' || p.id === 'bagmati');
/** The day the saved answer was fetched (the model's day: UTC). */
const TODAY = '2026-12-12';
const normal: RiverNormal = { lat: 26.875, lon: 87.125, months: [400, 350, 330, 380, 600, 1800, 4500, 5200, 3600, 1500, 800, 520], yearlyPeak: 9000, highest: 14000, highestYear: 2017 };
const YEARS = { from: 2008, to: 2021 };
const days = (flows: number[], end = TODAY): RiverDay[] => flows.map((flow, i) => ({ date: new Date(Date.parse(`${end}T00:00:00Z`) - (flows.length - 1 - i) * 86_400_000).toISOString().slice(0, 10), flow }));
/** Seven days ahead; those not given repeat the last. */
const ahead = (rows: Array<[number, number]>, start = 13): RiverForecastDay[] => Array.from({ length: 7 }, (_, i) => {
  const [median, max] = rows[Math.min(i, rows.length - 1)];
  return { date: `2026-12-${start + i}`, median, max };
});

describe('the river points', () => {
  test('20 rivers, each once, inside Nepal, in a known basin', () => {
    expect(RIVER_POINTS).toHaveLength(20);
    expect(new Set(RIVER_POINTS.map((p) => p.id)).size).toBe(20);
    for (const p of RIVER_POINTS) {
      expect(p.lat, p.id).toBeGreaterThan(26.3);
      expect(p.lat, p.id).toBeLessThan(30.5);
      expect(p.lon, p.id).toBeGreaterThan(80);
      expect(p.lon, p.id).toBeLessThan(88.3);
      expect(RIVER_BASINS, p.id).toContain(p.basin);
      // A cell centre of the model's 0.05° grid: …25 or …75 in the third decimal.
      expect(Math.round(p.lat * 1000) % 50, p.id).toBe(25);
      expect(Math.round(p.lon * 1000) % 50, p.id).toBe(25);
    }
  });
  test('one request asks for them all, in the model\'s own days', () => {
    const url = new URL(riverFlowsUrl(two));
    expect(url.origin + url.pathname).toBe('https://flood-api.open-meteo.com/v1/flood');
    expect(url.searchParams.get('latitude')).toBe('26.875,27.175');
    expect(url.searchParams.get('longitude')).toBe('87.125,85.475');
    // Asking for Nepal's days only relabels every day one later; it does not recompute them.
    expect(url.searchParams.get('timezone')).toBe('GMT');
    expect(url.searchParams.get('daily')).toBe('river_discharge,river_discharge_median,river_discharge_max');
    expect(riverToday(new Date('2026-12-12T19:30:00Z'))).toBe('2026-12-12'); // already the 13th in Nepal
  });
});

describe('reading the service\'s answer', () => {
  const flows = parseRiverFlows(two, fixture, TODAY);
  test('past days end today; the days ahead carry the middle and the highest of the runs', () => {
    expect(flows.map((f) => f.id)).toEqual(['koshi', 'bagmati']);
    const koshi = flows[0];
    expect(koshi.days).toHaveLength(31);
    expect(koshi.days[30]).toEqual({ date: '2026-12-12', flow: 493.31 });
    expect(koshi.forecast).toHaveLength(7);
    expect(koshi.forecast[0]).toEqual({ date: '2026-12-13', median: 483.17, max: 487.65 });
    expect(koshi.forecast.every((d) => d.max >= d.median)).toBe(true);
  });
  test('an answer for somewhere else, or out of order, is left out, not shown as this river', () => {
    expect(parseRiverFlows(two, [...(fixture as unknown[])].reverse(), TODAY)).toEqual([]);
  });
  test('rubbish gives nothing', () => {
    expect(parseRiverFlows(two, null, TODAY)).toEqual([]);
    expect(parseRiverFlows(two, { error: true, reason: 'limit' }, TODAY)).toEqual([]);
    expect(parseRiverFlows(two, [{ latitude: 26.875, longitude: 87.125, daily: { time: ['2026-12-12'], river_discharge: [500] } }], TODAY)).toEqual([]); // under a week
    expect(parseRiverFlows(two, [{ latitude: 26.875, longitude: 87.125, daily: { time: days(Array(8).fill(1)).map((d) => d.date), river_discharge: [5, 5, 5, -1, 'x', null, 5, 5] } }], TODAY)[0]?.days).toBeUndefined(); // five good days
  });
  test('a day ahead that has only the highest run is kept on that', () => {
    const time = [...days(Array(8).fill(1)).map((d) => d.date), '2026-12-13'];
    const got = parseRiverFlows(two, [{ latitude: 26.875, longitude: 87.125, daily: { time, river_discharge: [...Array(8).fill(5), null], river_discharge_median: Array(9).fill(null), river_discharge_max: [...Array(8).fill(null), 9] } }], TODAY);
    expect(got[0].forecast).toEqual([{ date: '2026-12-13', median: 9, max: 9 }]);
  });
  test('a stored answer read on a later day: old flows are not "now", and passed days are not "ahead"', () => {
    expect(isCurrent(flows[0], '2026-12-14')).toBe(true);
    expect(isCurrent(flows[0], '2026-12-15')).toBe(false);
    expect(riverRows(flows, '2026-12-15')).toEqual([]);
    expect(asOf(flows[0], '2026-12-14').forecast.map((d) => d.date)).toEqual(['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19']);
    const later = riverRows(flows, '2026-12-14', { ...YEARS, points: { koshi: normal } });
    expect(later[0].flow.forecast[0].date).toBe('2026-12-15');
    expect(later[0].summary.date).toBe('2026-12-12'); // and it says which day it is for
    // With too few days left there is no week's outlook to give.
    expect(summarise(asOf(flows[0], '2026-12-16'), { ...YEARS, points: { koshi: normal } }).outlook).toBeNull();
  });
});

describe('the wording', () => {
  test('flows to three figures at most', () => {
    expect([1397.2, 5203, 506.4, 53.08, 9.96, 6.91, 0.31].map(formatFlow)).toEqual(['1,400', '5,200', '506', '53', '10', '6.9', '0.3']);
    expect(dayAndMonth('2026-07-04')).toBe('4 July');
  });
  test('the usual follows the season through each month, not in steps', () => {
    expect(usualOn('2026-12-16', normal)).toBeCloseTo(520, 0); // mid-month: the month's mean
    expect(usualOn('2026-11-01', normal)).toBeCloseTo((1500 + 800) / 2, -2); // the join of October and November
    expect(usualOn('2026-10-31', normal)).toBeCloseTo((1500 + 800) / 2, -2);
    expect(usualOn('2026-12-31', normal)).toBeCloseTo((520 + 400) / 2, -1); // round the year's end
    expect(usualOn('2026-01-01', normal)).toBeCloseTo((520 + 400) / 2, -1);
    expect(usualOn('2026-12-16', undefined)).toBeNull();
    // The first of November in an ordinary year is ordinary, not "twice the usual for November".
    expect(vsUsual(1150, '2026-11-01', normal)?.level).toBe('usual');
  });
  test('against the usual for the time of year', () => {
    expect(vsUsual(505, '2026-12-16', normal)).toMatchObject({ level: 'usual', text: 'about the usual for the time of year' });
    expect(vsUsual(250, '2026-12-16', normal)?.text).toBe('less than half the usual for the time of year');
    expect(vsUsual(300, '2026-12-16', normal)?.text).toBe('below the usual for the time of year');
    expect(vsUsual(700, '2026-12-16', normal)?.text).toBe('above the usual for the time of year');
    expect(vsUsual(1100, '2026-12-16', normal)?.text).toBe('more than twice the usual for the time of year');
    expect(vsUsual(505, TODAY, undefined)).toBeNull(); // no yardstick, no claim
  });
  test('rising or falling is against the day a week before, by date', () => {
    expect(weekTrend(days([100, 100, 100, 100, 100, 100, 100, 120]))).toBe('rising');
    expect(weekTrend(days([100, 300, 300, 300, 300, 300, 300, 80]))).toBe('falling');
    expect(weekTrend(days([100, 100, 100, 100, 100, 100, 100, 110]))).toBe('steady');
    expect(weekTrend(days([100, 120]))).toBeNull();
    const gappy = days([100, 100, 100, 100, 100, 100, 100, 120]).filter((_, i) => i !== 0); // the day a week back is missing
    expect(weekTrend(gappy)).toBeNull();
  });
  test('a high flow needs the middle of the runs; one high run is only a possibility', () => {
    expect(outlook(ahead([[4000, 6000], [5000, 9500]]), normal, YEARS)).toEqual({ level: 'watch', text: 'Most of the model\'s runs stay lower, but the highest reaches 9,500 m³/s on 14 December: at or above this stretch\'s typical yearly peak (9,000 m³/s).' });
    expect(outlook(ahead([[5000, 15000]]), normal, YEARS)).toEqual({ level: 'watch', text: 'Most of the model\'s runs stay lower, but the highest reaches 15,000 m³/s on 13 December: above anything the model has for this stretch (2008 to 2021: 14,000 m³/s).' });
    expect(outlook(ahead([[9200, 9900], [8000, 12000]]), normal, YEARS)).toEqual({ level: 'high', text: 'Forecast to reach about 9,200 m³/s on 13 December: at or above this stretch\'s typical yearly peak (9,000 m³/s).' });
    expect(outlook(ahead([[15000, 16000]]), normal, YEARS)).toEqual({ level: 'very-high', text: 'The forecast for 13 December, about 15,000 m³/s, is above anything the model has for this stretch (2008 to 2021: 14,000 m³/s).' });
  });
  test('well short of that, a jump for the season is still said', () => {
    expect(outlook(ahead([[500, 520], [1300, 1500]]), normal, YEARS)).toEqual({ level: 'rise', text: 'Forecast to reach about 1,300 m³/s on 14 December, 2.4 times the usual for the time of year, though below this stretch\'s typical yearly peak (9,000 m³/s).' });
    expect(outlook(ahead([[500, 520], [510, 6000]]), normal, YEARS)).toEqual({ level: 'rise', text: 'The highest of the model\'s runs reaches 6,000 m³/s on 14 December, 11 times the usual for the time of year; most stay near 510 m³/s. Below this stretch\'s typical yearly peak (9,000 m³/s).' });
  });
  test('the quiet sentence says what was tested, and no more', () => {
    const quiet = outlook(ahead([[500, 520], [480, 900]]), normal, YEARS);
    expect(quiet).toEqual({ level: 'quiet', text: 'The forecast stays under twice the usual for the time of year, and below this stretch\'s typical yearly peak (9,000 m³/s).' });
    expect(quiet!.text).not.toMatch(/ordinary|normal|safe|no risk|nothing/i);
    // 99% of the peak is not "below" by a margin worth a word of comfort: it is a watch as soon as a run touches it.
    expect(outlook(ahead([[500, 9000]]), normal, YEARS)?.level).toBe('watch');
  });
  test('no yardstick or no week ahead: no outlook at all', () => {
    expect(outlook(ahead([[500, 520]]), undefined)).toBeNull();
    expect(outlook([], normal)).toBeNull();
    expect(outlook(ahead([[500, 520]]).slice(0, 4), normal)).toBeNull();
  });
  test('one line for a river, with or without a yardstick', () => {
    const [koshi, bagmati] = parseRiverFlows(two, fixture, TODAY);
    expect(summarise(koshi, null).line).toBe('493 m³/s, steady over the week');
    const withNormal = summarise(koshi, { ...YEARS, points: { koshi: normal } });
    expect(withNormal.line).toBe('493 m³/s, about the usual for the time of year, steady over the week');
    expect(withNormal.outlook?.level).toBe('quiet');
    // The saved answer has one run taking the Bagmati from 7 to 163 m³/s: that must not read as quiet.
    const real = summarise(bagmati, normalsFor(RIVER_POINTS, RIVER_NORMALS));
    expect(real.outlook?.level).toBe('rise');
    expect(real.outlook?.text).toMatch(/^The highest of the model's runs reaches 163 m³\/s on 15 December, \d+ times the usual for the time of year; most stay near 17 m³\/s\./);
  });
});

describe('the model\'s yardsticks, as built', () => {
  test('all 20 rivers have them, for the cell now in use', () => {
    expect(Object.keys(RIVER_NORMALS.points).sort()).toEqual(RIVER_POINTS.map((p) => p.id).sort());
    expect(Object.keys(normalsFor(RIVER_POINTS, RIVER_NORMALS).points)).toHaveLength(20);
  });
  test('yardsticks worked out for another cell are not used', () => {
    const moved = { ...YEARS, points: { koshi: { ...normal, lon: 87.175 } } };
    expect(normalsFor(RIVER_POINTS, moved).points).toEqual({});
    expect(riverRows(parseRiverFlows(two, fixture, TODAY), TODAY, moved)[0].summary.outlook).toBeNull();
  });
  test('twelve sensible months, a monsoon peak, and peaks in order', () => {
    for (const [id, n] of Object.entries(RIVER_NORMALS.points)) {
      expect(n.months, id).toHaveLength(12);
      expect(n.months.every((m) => m > 0), id).toBe(true);
      expect([5, 6, 7, 8], id).toContain(n.months.indexOf(Math.max(...n.months))); // June to September
      expect(n.yearlyPeak, id).toBeGreaterThan(Math.max(...n.months));
      expect(n.highest, id).toBeGreaterThanOrEqual(n.yearlyPeak);
      expect(n.highestYear, id).toBeGreaterThanOrEqual(RIVER_NORMALS.from);
      expect(n.highestYear, id).toBeLessThanOrEqual(RIVER_NORMALS.to);
    }
  });
});

describe('the river layer on the map', () => {
  const o = OVERLAYS.find((x) => x.key === 'rivers')!;
  const rows = riverRows(parseRiverFlows(two, fixture, TODAY), TODAY, { ...YEARS, points: { koshi: normal } });
  const envelope = { data: { rivers: rows.map(({ point, summary }) => ({ ...point, date: summary.date, flow: summary.flow, vsUsual: summary.usual, trend: summary.trend, outlook: summary.outlook })) } };
  test('each river is a point that carries its own words', () => {
    const fc = o.live!.toGeoJSON(envelope, Date.now());
    expect(fc.features).toHaveLength(2);
    expect(fc.features[0].geometry.coordinates).toEqual([87.125, 26.875]);
    expect(fc.features[0].properties).toMatchObject({ river: 'Koshi', place: 'Chatara', flow_label: '493', usual: 'about the usual for the time of year', trend: 'steady', level: 'quiet' });
    // No yardstick: no level and no claim.
    expect(fc.features[1].properties).toMatchObject({ river: 'Bagmati', usual: null, level: null, outlook: null });
  });
  test('the popup says it is a model, and for which day, every time', () => {
    const p = o.popup(o.live!.toGeoJSON(envelope, Date.now()).features[0].properties as Record<string, unknown>);
    expect(p.title).toBe('Koshi near Chatara');
    expect(p.subtitle).toBe('कोशी · the model for 12 December, not a gauge reading or a flood warning');
    expect(p.rows).toEqual([
      ['Flow', '493 m³/s, about the usual for the time of year'],
      ['Past week', 'Steady'],
      ['Next 7 days', 'The forecast stays under twice the usual for the time of year, and below this stretch’s typical yearly peak (9,000 m³/s).'.replace('’', '\'')],
    ]);
    expect(o.legend).toMatch(/amber/);
    expect(o.legend).toMatch(/not gauge readings or flood warnings/);
    expect(o.live!.credit).toContain('Copernicus Emergency Management Service');
  });
  test('a broken answer draws nothing', () => {
    expect(o.live!.toGeoJSON({ data: { rivers: [{ river: 'X' }, null, { flow: 5 }] } }, Date.now()).features).toEqual([]);
    expect(o.live!.toGeoJSON(null, Date.now()).features).toEqual([]);
  });
});
