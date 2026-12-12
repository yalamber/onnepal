import { describe, expect, test } from 'vitest';
import fixture from '../fixtures/flood-two-rivers.json';
import { RIVER_POINTS, RIVER_BASINS } from '@/lib/rivers/points';
import { RIVER_NORMALS, riverRows } from '@/lib/rivers/rows';
import { OVERLAYS } from '@/lib/map/overlays';
import {
  dayAndMonth, formatFlow, isCurrent, outlook, parseRiverFlows, riverFlowsUrl, summarise, vsUsual, weekTrend,
  type RiverDay, type RiverForecastDay, type RiverNormal,
} from '@/lib/rivers';

const two = RIVER_POINTS.filter((p) => p.id === 'koshi' || p.id === 'bagmati');
const TODAY = '2026-12-12';
const normal: RiverNormal = { months: [400, 350, 330, 380, 600, 1800, 4500, 5200, 3600, 1500, 800, 520], yearlyPeak: 9000, highest: 14000, highestYear: 2017 };
const days = (flows: number[], end = TODAY): RiverDay[] => flows.map((flow, i) => ({ date: new Date(Date.parse(`${end}T00:00:00Z`) - (flows.length - 1 - i) * 86_400_000).toISOString().slice(0, 10), flow }));
const ahead = (rows: Array<[number, number]>): RiverForecastDay[] => rows.map(([median, max], i) => ({ date: `2026-12-${13 + i}`, median, max }));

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
  test('one request asks for them all, in Nepal\'s days', () => {
    const url = new URL(riverFlowsUrl(two));
    expect(url.origin + url.pathname).toBe('https://flood-api.open-meteo.com/v1/flood');
    expect(url.searchParams.get('latitude')).toBe('26.875,27.175');
    expect(url.searchParams.get('longitude')).toBe('87.125,85.475');
    expect(url.searchParams.get('timezone')).toBe('Asia/Kathmandu');
    expect(url.searchParams.get('daily')).toBe('river_discharge,river_discharge_median,river_discharge_max');
  });
});

describe('reading the service\'s answer', () => {
  const flows = parseRiverFlows(two, fixture, TODAY);
  test('past days end today; the days ahead carry the middle and the highest of the runs', () => {
    expect(flows.map((f) => f.id)).toEqual(['koshi', 'bagmati']);
    const koshi = flows[0];
    expect(koshi.days).toHaveLength(31);
    expect(koshi.days[30]).toEqual({ date: '2026-12-12', flow: 504.82 });
    expect(koshi.forecast).toHaveLength(7);
    expect(koshi.forecast[0]).toEqual({ date: '2026-12-13', median: 493.31, max: 495.59 });
    expect(koshi.forecast.every((d) => d.max >= d.median)).toBe(true);
  });
  test('an answer for somewhere else, or out of order, is left out, not shown as this river', () => {
    const swapped = [...(fixture as unknown[])].reverse();
    expect(parseRiverFlows(two, swapped, TODAY)).toEqual([]);
  });
  test('rubbish gives nothing', () => {
    expect(parseRiverFlows(two, null, TODAY)).toEqual([]);
    expect(parseRiverFlows(two, { error: true, reason: 'limit' }, TODAY)).toEqual([]);
    expect(parseRiverFlows(two, [{ latitude: 26.875, longitude: 87.125, daily: { time: ['2026-12-12'], river_discharge: [500] } }], TODAY)).toEqual([]); // under a week
  });
  test('an answer that stops before today is not "today"', () => {
    const late = parseRiverFlows(two, fixture, '2026-12-25');
    expect(late[0].forecast).toEqual([]);
    expect(isCurrent(late[0], '2026-12-25')).toBe(false);
    expect(riverRows(late, '2026-12-25')).toEqual([]);
    expect(riverRows(flows, '2026-12-13').map((r) => r.point.river)).toEqual(['Koshi', 'Bagmati']);
    expect(isCurrent(flows[0], '2026-12-13')).toBe(true);
    expect(isCurrent(flows[0], '2026-12-14')).toBe(true);
    expect(isCurrent(flows[0], '2026-12-15')).toBe(false);
  });
});

describe('the wording', () => {
  test('flows to three figures at most', () => {
    expect([1397.2, 5203, 506.4, 53.08, 9.96, 6.91, 0.31].map(formatFlow)).toEqual(['1,400', '5,200', '506', '53', '10', '6.9', '0.3']);
    expect(dayAndMonth('2026-07-04')).toBe('4 July');
  });
  test('against the usual for the month', () => {
    expect(vsUsual(505, TODAY, normal)).toMatchObject({ level: 'usual', text: 'about the usual for December' });
    expect(vsUsual(250, TODAY, normal)?.text).toBe('less than half the usual for December');
    expect(vsUsual(300, TODAY, normal)?.text).toBe('below the usual for December');
    expect(vsUsual(700, TODAY, normal)?.text).toBe('above the usual for December');
    expect(vsUsual(1100, TODAY, normal)?.text).toBe('more than twice the usual for December');
    expect(vsUsual(4500, '2026-07-20', normal)?.text).toBe('about the usual for July');
    expect(vsUsual(505, TODAY, undefined)).toBeNull(); // no yardstick, no claim
  });
  test('rising or falling is against a week ago', () => {
    expect(weekTrend(days([100, 100, 100, 100, 100, 100, 100, 120]))).toBe('rising');
    expect(weekTrend(days([100, 300, 300, 300, 300, 300, 300, 80]))).toBe('falling');
    expect(weekTrend(days([100, 100, 100, 100, 100, 100, 100, 110]))).toBe('steady');
    expect(weekTrend(days([100, 120]))).toBeNull();
  });
  test('a high flow needs the middle of the runs; one high run is only a possibility', () => {
    expect(outlook(ahead([[500, 520], [480, 900]]), normal)).toEqual({ level: 'quiet', text: 'Nothing out of the ordinary in the next week’s forecast.' });
    expect(outlook(ahead([[4000, 6000], [5000, 9500]]), normal)).toEqual({ level: 'watch', text: 'Most of the model\'s runs stay lower, but the highest reaches 9,500 m³/s on 14 December: as high as this stretch gets in a typical year.' });
    expect(outlook(ahead([[9200, 9900], [8000, 12000]]), normal)).toEqual({ level: 'high', text: 'Forecast to reach about 9,200 m³/s on 13 December: as high as this stretch gets in a typical year.' });
    expect(outlook(ahead([[15000, 16000]]), normal, { from: 2008, to: 2021 })).toEqual({ level: 'very-high', text: 'The forecast for 13 December, about 15,000 m³/s, is above anything the model has for this stretch (2008 to 2021).' });
    expect(outlook(ahead([[500, 520]]), undefined)).toBeNull();
    expect(outlook([], normal)).toBeNull();
  });
  test('one line for a river, with or without a yardstick', () => {
    const koshi = parseRiverFlows(two, fixture, TODAY)[0];
    expect(summarise(koshi, null).line).toBe('505 m³/s, steady over the week');
    const withNormal = summarise(koshi, { from: 2008, to: 2021, points: { koshi: normal } });
    expect(withNormal.line).toBe('505 m³/s, about the usual for December, steady over the week');
    expect(withNormal.outlook?.level).toBe('quiet');
  });
});

describe('the model\'s yardsticks, as built', () => {
  test('every river that has them has twelve sensible months and a monsoon peak', () => {
    const ids = new Set(RIVER_POINTS.map((p) => p.id));
    for (const [id, n] of Object.entries(RIVER_NORMALS.points)) {
      if (!ids.has(id)) continue;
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
  const rows = riverRows(parseRiverFlows(two, fixture, TODAY), TODAY, { from: 2008, to: 2021, points: { koshi: normal } });
  const envelope = { data: { rivers: rows.map(({ point, summary }) => ({ ...point, date: summary.date, flow: summary.flow, vsUsual: summary.usual, trend: summary.trend, outlook: summary.outlook })) } };
  test('each river is a point that carries its own words', () => {
    const fc = o.live!.toGeoJSON(envelope, Date.now());
    expect(fc.features).toHaveLength(2);
    expect(fc.features[0].geometry.coordinates).toEqual([87.125, 26.875]);
    expect(fc.features[0].properties).toMatchObject({ river: 'Koshi', place: 'Chatara', flow_label: '505', usual: 'about the usual for December', trend: 'steady', level: 'quiet' });
    expect(fc.features[1].properties).toMatchObject({ river: 'Bagmati', usual: null, level: 'quiet' });
  });
  test('the popup says it is a model, every time', () => {
    const p = o.popup(o.live!.toGeoJSON(envelope, Date.now()).features[0].properties as Record<string, unknown>);
    expect(p.title).toBe('Koshi near Chatara');
    expect(p.subtitle).toBe('कोशी · modelled, not a gauge reading or a flood warning');
    expect(p.rows).toEqual([
      ['Flow', '505 m³/s, about the usual for December'],
      ['This week', 'Steady'],
      ['Next 7 days', 'Nothing out of the ordinary in the next week’s forecast.'],
    ]);
    expect(o.legend).toMatch(/Not gauge readings or flood warnings/);
    expect(o.live!.credit).toContain('CC BY 4.0');
  });
  test('a broken answer draws nothing', () => {
    expect(o.live!.toGeoJSON({ data: { rivers: [{ river: 'X' }, null, { flow: 5 }] } }, Date.now()).features).toEqual([]);
    expect(o.live!.toGeoJSON(null, Date.now()).features).toEqual([]);
  });
});
