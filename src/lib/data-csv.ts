/**
 * Each dataset as a table for a spreadsheet: /api/data/<dataset>.csv.
 *
 * The tables are cut from the same answer the JSON gives, so the two cannot
 * disagree. A file opens with a few rows saying where the figures come from
 * and on what terms (several of the licences ask that this travel with every
 * copy), then a blank line, then the table. Pure, and tested.
 */

export type Cell = string | number | boolean | null | undefined;

export interface CsvTable {
  key: string;
  title: string;
  columns: string[];
  rows: Cell[][];
  /** Rows for the top of the file, beside the source and licence: the dataset's own notes. */
  notes?: Array<[string, string]>;
  /** Set when this table's licence is not the dataset's (the earthquakes since 1900). */
  licence?: string;
}

/** The tables of each dataset; the first is what a plain `.csv` gives, the others are `?table=<key>`. */
export const DATASET_TABLES: Record<string, Array<{ key: string; title: string }>> = {
  forex: [{ key: 'rates', title: 'Today\'s rates' }, { key: 'usd-history', title: 'US dollar, day by day' }],
  gold: [{ key: 'history', title: 'Gold and silver, day by day' }],
  vegetables: [{ key: 'prices', title: 'Today\'s prices' }, { key: 'history', title: 'Staples, day by day' }],
  fuel: [{ key: 'depots', title: 'Prices by depot' }, { key: 'revisions', title: 'Kathmandu price revisions' }],
  air: [{ key: 'history', title: 'Kathmandu, day by day' }],
  weather: [{ key: 'now', title: 'Now, by town' }, { key: 'forecast', title: 'Forecast, by town and day' }],
  earthquakes: [{ key: 'recent', title: 'Recent earthquakes' }, { key: 'largest', title: 'Magnitude 6 and above since 1900' }],
  fires: [{ key: 'hotspots', title: 'Hotspots' }, { key: 'daily-counts', title: 'Hotspots a day' }],
  rivers: [{ key: 'rivers', title: 'Today, by river' }, { key: 'daily', title: 'Each day, by river' }],
  economy: [{ key: 'series', title: 'Indicators by year' }],
  society: [{ key: 'series', title: 'Indicators by year' }],
  population: [{ key: 'districts', title: 'Districts' }, { key: 'provinces', title: 'Provinces' }],
  hospitals: [{ key: 'hospitals', title: 'Hospitals' }],
};

// ---- Writing ---------------------------------------------------------------

/**
 * One cell. Text that a spreadsheet would run as a formula (it starts with
 * =, +, - or @) gets a leading apostrophe: names here come from open maps
 * that anyone can edit.
 */
export function csvCell(value: Cell): string {
  if (value == null) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) || text !== text.trim() ? `"${text.replace(/"/g, '""')}"` : text;
}

const line = (cells: Cell[]) => cells.map(csvCell).join(',');

/** The file: what it is and whose (two columns), a blank line, the header, the rows. UTF-8 with a byte-order mark, CRLF. */
export function toCsv(table: CsvTable, about: Array<[string, string]>): string {
  const lines = [...about.map(([k, v]) => line([k, v])), '', line(table.columns), ...table.rows.map(line)];
  return `﻿${lines.join('\r\n')}\r\n`;
}

/** What an address asks for: `population.csv`, or `population?format=csv&table=provinces`. */
export function csvRequest(slugParam: string, format: string | null, table: string | null): { slug: string; csv: boolean; table: string | null } {
  const lower = slugParam.toLowerCase();
  const dotCsv = lower.endsWith('.csv');
  return { slug: dotCsv ? lower.slice(0, -4) : slugParam, csv: dotCsv || format === 'csv', table: table || null };
}

export const csvFileName = (slug: string, table: string, isDefault: boolean): string => `onnepal-${slug}${isDefault ? '' : `-${table}`}.csv`;

/** The address of a table's file. */
export const csvHref = (slug: string, table?: string): string => {
  const first = DATASET_TABLES[slug]?.[0]?.key;
  return `/api/data/${slug}.csv${table && table !== first ? `?table=${table}` : ''}`;
};

// ---- Reading the JSON answer -------------------------------------------------

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && !Array.isArray(x)) as Obj[] : []);
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
/** An instant as UTC to the second: "2026-12-10T03:04:05Z". */
const utc = (v: unknown): string | null => {
  const ms = num(v);
  if (ms == null) return null;
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : `${d.toISOString().slice(0, 19)}Z`;
};
const notes = (pairs: Array<[string, unknown]>): Array<[string, string]> => pairs.flatMap(([k, v]) => (str(v) ? [[k, str(v)!] as [string, string]] : []));
/** Every key any row's `prices` holds, in the order first seen. */
const priceKeys = (rows: Obj[]): string[] => [...new Set(rows.flatMap((r) => Object.keys(obj(r.prices))))];

type Builder = (data: Obj) => Omit<CsvTable, 'key' | 'title'>;

const indicators: Builder = (d) => ({
  columns: ['code', 'indicator', 'unit', 'year', 'value'],
  rows: list(d.indicators).flatMap((i) => list(i.series).map((p) => [str(i.id), str(i.label), str(i.note) ?? str(i.unit), num(p.year), num(p.value)])),
});

const population = (first: 'district' | 'province'): Builder => (d) => ({
  columns: [...(first === 'district' ? ['district', 'province'] : ['province', 'districts']), 'year', 'people', 'female', 'male', 'under_15', 'aged_15_to_64', 'aged_65_and_over', 'area_km2', 'people_per_km2'],
  rows: list(first === 'district' ? d.districts : d.provinces).map((r) => [
    str(r.name), first === 'district' ? str(r.province) : num(r.districts), num(d.year),
    num(r.total), num(r.female), num(r.male), num(r.under15), num(r.working), num(r.over65), num(r.areaKm2), num(r.perKm2),
  ]),
  notes: notes([['Note', d.note], ['Changes', d.changes], ['Areas', d.areaNote]]),
});

const BUILDERS: Record<string, Record<string, Builder>> = {
  forex: {
    rates: (d) => {
      const today = obj(d.rates);
      return { columns: ['date', 'currency', 'name', 'units', 'buy_npr', 'sell_npr'], rows: list(today.rates).map((r) => [str(today.date), str(r.iso3), str(r.name), num(r.unit), num(r.buy), num(r.sell)]) };
    },
    'usd-history': (d) => ({ columns: ['date', 'buy_npr', 'sell_npr'], rows: list(d.usdHistory).map((p) => [str(p.date), num(p.buy), num(p.sell)]) }),
  },
  gold: {
    history: (d) => ({ columns: ['day', 'fine_gold_npr_per_tola', 'silver_npr_per_tola'], rows: list(d.history).map((p) => [str(p.day), num(p.tola), num(p.silver)]) }),
  },
  vegetables: {
    prices: (d) => ({ columns: ['item', 'item_ne', 'unit', 'min_npr', 'max_npr', 'avg_npr'], rows: list(d.prices).map((r) => [str(r.nameEn), str(r.name), str(r.unit), num(r.min), num(r.max), num(r.avg)]) }),
    history: (d) => ({
      columns: ['item', 'day', 'min_npr', 'max_npr', 'avg_npr'],
      rows: Object.entries(obj(d.history)).flatMap(([key, points]) => list(points).map((p) => {
        const v = obj(p.payload);
        return [key.replace(/^veg:/, ''), str(p.day), num(v.min), num(v.max), num(v.avg)];
      })),
    }),
  },
  fuel: {
    depots: (d) => {
      const depots = list(d.depots);
      const keys = priceKeys(depots);
      return { columns: ['effective_date', 'depot', ...keys], rows: depots.map((r) => [str(d.effectiveDate), str(r.depot), ...keys.map((k) => num(obj(r.prices)[k]))]) };
    },
    revisions: (d) => {
      const revisions = list(d.revisions);
      const keys = priceKeys(revisions);
      return { columns: ['date', ...keys, 'changed'], rows: revisions.map((r) => [str(r.date), ...keys.map((k) => num(obj(r.prices)[k])), Array.isArray(r.changed) ? r.changed.filter((x) => typeof x === 'string').join('; ') : null]) };
    },
  },
  air: {
    history: (d) => ({ columns: ['day', 'us_aqi', 'pm25_ug_m3'], rows: list(d.history).map((p) => [str(p.day), num(p.aqi), num(p.pm25)]) }),
  },
  weather: {
    now: (d) => ({ columns: ['town', 'lat', 'lon', 'temp_c', 'wmo_weather_code', 'us_aqi', 'pm25_ug_m3'], rows: list(d.places).map((p) => [str(p.name), num(p.lat), num(p.lon), num(p.tempC), num(p.weatherCode), num(p.aqi), num(p.pm25)]) }),
    forecast: (d) => ({
      columns: ['town', 'day', 'wmo_weather_code', 'max_c', 'min_c', 'rain_chance_pct', 'precipitation_mm', 'snow_cm'],
      rows: list(d.places).flatMap((p) => list(p.forecast).map((f) => [str(p.name), str(f.day), num(f.code), num(f.maxC), num(f.minC), num(f.rainPct), num(f.rainMm), num(f.snowCm)])),
    }),
  },
  earthquakes: {
    recent: (d) => ({ columns: ['time_utc', 'magnitude', 'place', 'depth_km', 'lat', 'lon', 'id', 'url'], rows: list(d.quakes).map((q) => [utc(q.timeMs), num(q.mag), str(q.place), num(q.depthKm), num(q.lat), num(q.lon), str(q.id), str(q.url)]) }),
    largest: (d) => {
      const big = obj(d.largest);
      const sources = Array.isArray(big.sources) ? big.sources.filter((s) => typeof s === 'string').join('; ') : null;
      return {
        columns: ['time_utc', 'magnitude', 'name', 'place', 'depth_km', 'lat', 'lon', 'catalogue', 'id', 'url'],
        rows: list(big.quakes).map((q) => [utc(q.timeMs), num(q.mag), str(q.name), str(q.place), num(q.depthKm), num(q.lat), num(q.lon), str(q.source), str(q.id), str(q.url)]),
        notes: notes([['Sources', sources], ['Note', big.note], ['Changes', big.changes]]),
        licence: str(big.license) ? `${str(big.license)}${str(big.licenseUrl) ? ` (${str(big.licenseUrl)})` : ''}` : undefined,
      };
    },
  },
  fires: {
    hotspots: (d) => ({ columns: ['time_utc', 'lat', 'lon', 'frp_mw', 'confidence', 'night', 'near_town', 'near_km'], rows: list(d.hotspots).map((h) => [utc(h.timeMs), num(h.lat), num(h.lon), num(h.frp), str(h.confidence), bool(h.night), str(obj(h.near).name), num(obj(h.near).km)]) }),
    'daily-counts': (d) => ({ columns: ['day', 'hotspots'], rows: list(d.dailyCounts).map((c) => [str(c.day), num(c.count)]) }),
  },
  rivers: {
    rivers: (d) => ({
      columns: ['river', 'river_ne', 'place', 'basin', 'lat', 'lon', 'date', 'flow_m3s', 'usual_m3s', 'trend', 'outlook', 'typical_yearly_peak_m3s'],
      rows: list(d.rivers).map((r) => {
        const usual = num(obj(r.vsUsual).usual);
        return [str(r.river), str(r.riverNe), str(r.place), str(r.basin), num(r.lat), num(r.lon), str(r.date), num(r.flow), usual == null ? null : Math.round(usual), str(r.trend), str(obj(r.outlook).level), num(obj(r.normal).yearlyPeak)];
      }),
      notes: notes([['Note', d.note], ['Notice', d.notice]]),
    }),
    daily: (d) => ({
      columns: ['river', 'place', 'date', 'kind', 'flow_m3s', 'highest_run_m3s'],
      rows: list(d.rivers).flatMap((r) => [
        ...list(r.days).map((p): Cell[] => [str(r.river), str(r.place), str(p.date), 'modelled', num(p.flow), null]),
        ...list(r.forecast).map((p): Cell[] => [str(r.river), str(r.place), str(p.date), 'forecast', num(p.median), num(p.max)]),
      ]),
      notes: notes([['Note', d.note], ['Notice', d.notice], ['Days', d.days]]),
    }),
  },
  economy: { series: indicators },
  society: { series: indicators },
  population: { districts: population('district'), provinces: population('province') },
  hospitals: {
    hospitals: (d) => ({ columns: ['name', 'name_ne', 'district', 'lat', 'lon'], rows: list(d.hospitals).map((h) => [str(h.name), str(h.nameNe), str(h.district), num(h.lat), num(h.lon)]), notes: notes([['Note', d.note]]) }),
  },
};

/** A dataset's table from its JSON `data`; the first table when none is named. Null for a dataset or table there is not. */
export function datasetTable(slug: string, table: string | null, data: unknown): CsvTable | null {
  const tables = Object.hasOwn(DATASET_TABLES, slug) ? DATASET_TABLES[slug] : null;
  const meta = tables ? (table == null ? tables[0] : tables.find((t) => t.key === table)) : null;
  const build = meta ? BUILDERS[slug]?.[meta.key] : null;
  if (!meta || !build) return null;
  return { ...meta, ...build(obj(data)) };
}
