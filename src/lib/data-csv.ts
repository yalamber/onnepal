/**
 * Each dataset as a table for a spreadsheet: /api/data/<dataset>.csv.
 *
 * The tables are cut from the same answer the JSON gives, so the two cannot
 * disagree. A file opens with a few rows saying where the figures come from
 * and on what terms (several of the licences ask that this travel with every
 * copy), then a blank line, then the table. Pure, and tested.
 */
import { BIG_QUAKES_FILE_CHANGES } from './big-quakes';
import type { DatasetSource } from './open-data';

export type Cell = string | number | boolean | null | undefined;

export interface CsvTable {
  key: string;
  title: string;
  columns: string[];
  rows: Cell[][];
  /** Rows for the top of the file, beside the source and licence: the dataset's own notes. */
  notes?: Array<[string, string]>;
  /** Set when this table's source, licence or age is not the dataset's (the two earthquake lists). */
  source?: string;
  licence?: string;
  updatedAt?: number | null;
}

/** The tables of each dataset; the first is what a plain `.csv` gives, the others are `?table=<key>`. */
export const DATASET_TABLES: Record<string, Array<{ key: string; title: string }>> = {
  forex: [{ key: 'rates', title: 'Today\'s rates' }, { key: 'usd-history', title: 'US dollar day by day' }, { key: 'days', title: 'Every currency day by day' }],
  gold: [{ key: 'history', title: 'Gold and silver day by day' }],
  vegetables: [{ key: 'prices', title: 'Today\'s prices' }, { key: 'history', title: 'Staples day by day' }],
  fuel: [{ key: 'depots', title: 'Prices by depot' }, { key: 'revisions', title: 'Kathmandu price revisions' }],
  air: [{ key: 'history', title: 'Kathmandu day by day' }],
  weather: [{ key: 'now', title: 'Now by town' }, { key: 'forecast', title: 'Forecast by town and day' }],
  earthquakes: [{ key: 'recent', title: 'Recent earthquakes' }, { key: 'largest', title: 'Magnitude 6 and above since 1900' }],
  fires: [{ key: 'hotspots', title: 'Hotspots' }, { key: 'daily-counts', title: 'Hotspots a day' }],
  rivers: [{ key: 'rivers', title: 'Today by river' }, { key: 'daily', title: 'Each day by river' }],
  economy: [{ key: 'series', title: 'Indicators by year' }],
  society: [{ key: 'series', title: 'Indicators by year' }],
  neighbours: [{ key: 'figures', title: 'Latest figure by country' }],
  tourism: [{ key: 'yearly', title: 'Arrivals by year' }, { key: 'monthly', title: 'Arrivals by month' }, { key: 'nationality', title: 'Arrivals by nationality' }, { key: 'earnings', title: 'Earnings by fiscal year' }],
  schools: [{ key: 'provinces', title: 'By province and year' }, { key: 'districts', title: 'Schools by district' }],
  population: [{ key: 'districts', title: 'Districts' }, { key: 'provinces', title: 'Provinces' }],
  hospitals: [{ key: 'hospitals', title: 'Hospitals' }],
};

// ---- Writing ---------------------------------------------------------------

/**
 * One cell. Text that a spreadsheet would run as a formula (it starts with
 * =, +, - or @, after any spaces) gets a leading apostrophe: names here come
 * from open maps that anyone can edit. A semicolon is quoted too, since
 * spreadsheets in many countries split on it.
 */
export function csvCell(value: Cell): string {
  if (value == null) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return String(value);
  const text = /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",;\r\n]/.test(text) || text !== text.trim() ? `"${text.replace(/"/g, '""')}"` : text;
}

const line = (cells: Cell[]) => cells.map(csvCell).join(',');

/** The file: what it is and whose (two columns), a blank line, the header, the rows. UTF-8 with a byte-order mark, CRLF. */
export function toCsv(table: CsvTable, about: Array<[string, string]>): string {
  const lines = [...about.map(([k, v]) => line([k, v])), '', line(table.columns), ...table.rows.map(line)];
  return `\ufeff${lines.join('\r\n')}\r\n`;
}

/** What an address asks for: `population.csv`, or `population?format=csv&table=provinces`. */
export function csvRequest(slugParam: string, format: string | null, table: string | null): { slug: string; csv: boolean; table: string | null } {
  const dotCsv = /\.csv$/i.test(slugParam);
  return { slug: dotCsv ? slugParam.slice(0, -4) : slugParam, csv: dotCsv || format === 'csv', table: table || null };
}

/** The rows that open a file: what it is, whose, on what terms, what to bear in mind, and how fresh. */
export function aboutRows(o: { slug: string; table: CsvTable; source: DatasetSource; mind?: string; updatedAt: number | null }): Array<[string, string]> {
  const updatedAt = o.table.updatedAt === undefined ? o.updatedAt : o.table.updatedAt;
  return [
    ['Dataset', `${o.slug}: ${o.table.title}`],
    ['Source', o.table.source ?? `${o.source.name} (${o.source.url})`],
    ['Licence', o.table.licence ?? `${o.source.license}${o.source.licenseUrl ? ` (${o.source.licenseUrl})` : ''}`],
    ...(o.mind ? [['Bear in mind', o.mind] as [string, string]] : []),
    ...(o.table.notes ?? []),
    ['From', `https://onnepal.com/data/${o.slug}`],
    ['Updated', updatedAt ? new Date(updatedAt).toISOString() : 'unknown'],
  ];
}

/** Whether a dataset has the table asked for (the first, when none is named). */
export const hasTable = (slug: string, table: string | null): boolean =>
  Object.hasOwn(DATASET_TABLES, slug) && (table == null || DATASET_TABLES[slug].some((t) => t.key === table));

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
const round2 = (v: number | null): number | null => (v == null ? null : Math.round(v * 100) / 100);

/** Nepal Oil Corporation's products in a fixed order, each column saying what the price is for. */
const FUEL_COLUMNS: Array<[string, string]> = [
  ['petrol', 'petrol_npr_per_litre'], ['diesel', 'diesel_npr_per_litre'], ['kerosene', 'kerosene_npr_per_litre'],
  ['lpg', 'lpg_npr_per_14_2kg_cylinder'], ['atf', 'jet_fuel_duty_paid_npr_per_litre'],
];
/** The fuels any row prices: the known ones in their order, then any new one under its own key. */
function fuelColumns(rows: Obj[]): Array<[string, string]> {
  const seen = new Set(rows.flatMap((r) => Object.keys(obj(r.prices))));
  const known = FUEL_COLUMNS.filter(([key]) => seen.has(key));
  const others = [...seen].filter((key) => !FUEL_COLUMNS.some(([k]) => k === key)).sort().map((key): [string, string] => [key, `${key.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}_npr`]);
  return [...known, ...others];
}

/** What a World Bank figure is counted in. The site's own unit codes say how a figure is shown ("usd-bn"), not what the number is. */
export const INDICATOR_UNITS: Record<string, string> = {
  'usd-bn': 'US dollars', usd: 'US dollars', pct: 'percent', 'people-m': 'people', people: 'people', years: 'years',
  'per-1000': 'per 1,000', 'per-100k': 'per 100,000', births: 'births per woman', tonnes: 'tonnes',
};

type Builder = (data: Obj) => Omit<CsvTable, 'key' | 'title'>;

/** What every copy of the river figures carries: that it is a model, whose, what the yardsticks are, and where the official word is. */
const riverNotes = (d: Obj): Array<[string, string]> => notes([
  ['Note', d.note], ['Notice', d.notice], ['Days', d.days], ['Yardsticks', d.yardsticks],
  ['Outlook', 'A sentence on what the forecast was tested against; it never says a river is safe.'],
  ['Official', str(obj(d.official).name) ? `${str(obj(d.official).name)}${str(obj(d.official).href) ? ` (${str(obj(d.official).href)})` : ''}` : null],
]);

const indicators: Builder = (d) => ({
  columns: ['code', 'indicator', 'unit', 'definition', 'year', 'value'],
  rows: list(d.indicators).flatMap((i) => {
    const unit = str(i.unit);
    return list(i.series).map((p) => [str(i.id), str(i.label), unit && Object.hasOwn(INDICATOR_UNITS, unit) ? INDICATOR_UNITS[unit] : unit, str(i.note), num(p.year), num(p.value)]);
  }),
  notes: [['Changes', 'Indicator names and definitions are in OnNepal\'s words; the code is the World Bank\'s, and its own definition is the one that holds.']],
});

const population = (first: 'district' | 'province'): Builder => (d) => ({
  columns: [...(first === 'district' ? ['district', 'province'] : ['province', 'districts']), 'year', 'people', 'female', 'male', 'under_15', 'aged_15_to_64', 'aged_65_and_over', 'area_km2', 'people_per_km2'],
  rows: list(first === 'district' ? d.districts : d.provinces).map((r) => [
    str(r.name), first === 'district' ? str(r.province) : num(r.districts), num(d.year),
    num(r.total), num(r.female), num(r.male), num(r.under15), num(r.working), num(r.over65), num(r.areaKm2), num(r.perKm2),
  ]),
  notes: notes([['Note', d.note], ['Changes', d.changes], ['Areas', d.areaNote]]),
});

const tourismNotes = (d: Obj) => notes([['Note', d.note], ['Preliminary', d.preliminary], ['As printed', d.sourceErrors], ['Changes', d.changes]]);

const schoolNotes = (d: Obj) => notes([['Note', d.note], ['Gaps', d.gaps], ['As printed', d.asPrinted], ['Changes', d.changes]]);

const BUILDERS: Record<string, Record<string, Builder>> = {
  tourism: {
    yearly: (d) => ({
      columns: ['year', 'arrivals', 'by_air', 'by_land', 'from_india', 'from_other_countries', 'average_stay_days'],
      rows: list(d.yearly).map((r) => [num(r.year), num(r.total), num(r.air), num(r.land), num(r.india), num(r.others), num(r.stayDays)]),
      notes: tourismNotes(d),
    }),
    monthly: (d) => ({
      columns: ['year', 'month', 'arrivals', 'figure'],
      rows: list(d.monthly).map((r) => [num(r.year), num(r.month), num(r.arrivals), r.final === true ? 'final' : 'preliminary']),
      notes: tourismNotes(d),
    }),
    nationality: (d) => ({
      columns: ['year', 'country', 'arrivals', 'note'],
      rows: list(d.nationality).map((r) => [num(r.year), str(r.country), num(r.arrivals), str(r.note)]),
      notes: tourismNotes(d),
    }),
    earnings: (d) => ({
      columns: ['fiscal_year_bs', 'fiscal_year_ad', 'earnings_npr_million', 'npr_per_usd', 'earnings_usd_million', 'part_year'],
      rows: list(d.earnings).map((r) => [str(r.fiscalYear), str(r.fiscalYearAd), num(r.nprMillion), num(r.nprPerUsd), num(r.usdMillion), str(r.partial)]),
      notes: tourismNotes(d),
    }),
  },
  schools: {
    provinces: (d) => ({
      columns: ['school_year_bs', 'school_year_ad', 'province', 'schools', 'community_schools', 'institutional_schools',
        'eced_children', 'eced_girls', 'grade_1_8_students', 'grade_1_8_girls', 'grade_9_12_students', 'grade_9_12_girls'],
      rows: list(d.years).flatMap((y) => Object.entries(obj(y.places)).map(([place, v]) => {
        const p = obj(v); const sc = obj(p.schools); const st = obj(p.students);
        const s = (k: string) => obj(st[k]);
        return [num(y.bs), str(y.ad), place, num(sc.total), num(sc.community), num(sc.institutional),
          num(s('eced').total), num(s('eced').girls), num(s('basic').total), num(s('basic').girls), num(s('secondary').total), num(s('secondary').girls)];
      })),
      notes: schoolNotes(d),
    }),
    districts: (d) => ({
      columns: ['school_year_bs', 'school_year_ad', 'district', 'province', 'schools', 'community_schools', 'institutional_schools', 'schools_to_grade_8_at_most', 'schools_with_grade_9_or_above'],
      rows: list(d.districts).map((r) => [num(r.year), str(r.yearAd), str(r.district), str(r.province), num(r.schools), num(r.community), num(r.institutional), num(r.basicOnly), num(r.secondary)]),
      notes: schoolNotes(d),
    }),
  },
  forex: {
    rates: (d) => {
      const today = obj(d.rates);
      return { columns: ['date', 'currency', 'name', 'units', 'buy_npr', 'sell_npr'], rows: list(today.rates).map((r) => [str(today.date), str(r.iso3), str(r.name), num(r.unit), num(r.buy), num(r.sell)]) };
    },
    'usd-history': (d) => ({ columns: ['date', 'buy_npr', 'sell_npr'], rows: list(d.usdHistory).map((p) => [str(p.date), num(p.buy), num(p.sell)]) }),
    // One row for each currency on each day. A rate is for `units` of the currency (10 yen, 100 won).
    days: (d) => {
      const units = obj(d.units);
      return {
        columns: ['date', 'currency', 'units', 'buy_npr', 'sell_npr'],
        rows: list(d.days).flatMap((day) => Object.entries(obj(day.rates)).map(([iso, r]) => [str(day.date), iso, Object.hasOwn(units, iso) ? num(units[iso]) : null, num(obj(r).buy), num(obj(r).sell)])),
      };
    },
  },
  gold: {
    history: (d) => ({ columns: ['day', 'fine_gold_npr_per_tola', 'silver_npr_per_tola'], rows: list(d.history).map((p) => [str(p.day), num(p.tola), num(p.silver)]) }),
  },
  vegetables: {
    prices: (d) => ({
      columns: ['item_en', 'item_ne', 'unit_en', 'unit_ne', 'min_npr', 'max_npr', 'avg_npr'],
      rows: list(d.prices).map((r) => [str(r.en) ?? str(r.nameEn), str(r.name), str(r.unitEn), str(r.unit), num(r.min), num(r.max), num(r.avg)]),
      notes: notes([['Names', d.namesNote]]),
    }),
    history: (d) => ({
      columns: ['item_key', 'day', 'min_npr', 'max_npr', 'avg_npr'],
      rows: Object.entries(obj(d.history)).flatMap(([key, points]) => list(points).map((p) => {
        const v = obj(p.payload);
        return [key.replace(/^veg:/, ''), str(p.day), num(v.min), num(v.max), num(v.avg)];
      })),
    }),
  },
  fuel: {
    depots: (d) => {
      const depots = list(d.depots);
      const fuels = fuelColumns(depots);
      return { columns: ['effective_date', 'depot', ...fuels.map(([, column]) => column)], rows: depots.map((r) => [str(d.effectiveDate), str(r.depot), ...fuels.map(([k]) => num(obj(r.prices)[k]))]) };
    },
    revisions: (d) => {
      const revisions = list(d.revisions);
      const fuels = fuelColumns(revisions);
      return { columns: ['date', ...fuels.map(([, column]) => column), 'changed'], rows: revisions.map((r) => [str(r.date), ...fuels.map(([k]) => num(obj(r.prices)[k])), Array.isArray(r.changed) ? r.changed.filter((x) => typeof x === 'string').join(' ') : null]) };
    },
  },
  air: {
    history: (d) => ({
      columns: ['day', 'mean_us_aqi', 'mean_pm25_ug_m3'], rows: list(d.history).map((p) => [str(p.day), num(p.aqi), num(p.pm25)]),
      notes: [['Changes', 'Each row is OnNepal\'s mean of the model\'s hourly values for that day in Kathmandu.']],
    }),
  },
  weather: {
    now: (d) => ({ columns: ['town', 'lat', 'lon', 'temp_c', 'wmo_weather_code', 'us_aqi', 'pm25_ug_m3'], rows: list(d.places).map((p) => [str(p.name), num(p.lat), num(p.lon), num(p.tempC), num(p.weatherCode), num(p.aqi), num(p.pm25)]) }),
    forecast: (d) => ({
      columns: ['town', 'day', 'wmo_weather_code', 'max_c', 'min_c', 'precipitation_chance_pct', 'precipitation_mm', 'snow_cm'],
      rows: list(d.places).flatMap((p) => list(p.forecast).map((f) => [str(p.name), str(f.day), num(f.code), num(f.maxC), num(f.minC), num(f.rainPct), num(f.rainMm), num(f.snowCm)])),
    }),
  },
  earthquakes: {
    recent: (d) => ({ licence: 'Public domain (US government work)', columns: ['time_utc', 'magnitude', 'place', 'depth_km', 'lat', 'lon', 'id', 'url'], rows: list(d.quakes).map((q) => [utc(q.timeMs), num(q.mag), str(q.place), num(q.depthKm), num(q.lat), num(q.lon), str(q.id), str(q.url)]) }),
    largest: (d) => {
      const big = obj(d.largest);
      const sources = Array.isArray(big.sources) ? big.sources.filter((s) => typeof s === 'string').join('; ') : null;
      return {
        columns: ['time_utc', 'magnitude', 'name', 'place', 'depth_km', 'lat', 'lon', 'catalogue', 'id', 'url'],
        rows: list(big.quakes).map((q) => [utc(q.timeMs), num(q.mag), str(q.name), str(q.place), num(q.depthKm), num(q.lat), num(q.lon), str(q.source), str(q.id), str(q.url)]),
        notes: notes([['Note', big.note], ['Changes', BIG_QUAKES_FILE_CHANGES]]),
        source: sources || undefined,
        updatedAt: num(big.updatedAt),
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
      columns: ['river', 'river_ne', 'place', 'basin', 'lat', 'lon', 'date', 'flow_m3s', 'usual_m3s', 'trend', 'typical_yearly_peak_m3s', 'outlook', 'outlook_in_words'],
      rows: list(d.rivers).map((r) => [
        str(r.river), str(r.riverNe), str(r.place), str(r.basin), num(r.lat), num(r.lon), str(r.date), num(r.flow), round2(num(obj(r.vsUsual).usual)),
        str(r.trend), num(obj(r.normal).yearlyPeak), str(obj(r.outlook).level), str(obj(r.outlook).text),
      ]),
      notes: riverNotes(d),
    }),
    daily: (d) => ({
      columns: ['river', 'place', 'date', 'kind', 'flow_m3s', 'highest_run_m3s'],
      rows: list(d.rivers).flatMap((r) => [
        ...list(r.days).map((p): Cell[] => [str(r.river), str(r.place), str(p.date), 'modelled', num(p.flow), null]),
        ...list(r.forecast).map((p): Cell[] => [str(r.river), str(r.place), str(p.date), 'forecast', num(p.median), num(p.max)]),
      ]),
      notes: riverNotes(d),
    }),
  },
  economy: { series: indicators },
  society: { series: indicators },
  neighbours: {
    figures: (d) => {
      const defs = list(d.indicators);
      return {
        columns: ['country', 'iso3', 'code', 'indicator', 'unit', 'definition', 'year', 'value'],
        rows: list(d.countries).flatMap((c) => defs.map((i) => {
          const cell = obj(obj(c.figures)[str(i.id) ?? '']);
          const unit = str(i.unit);
          return [str(c.name), str(c.iso3), str(i.id), str(i.label), unit && Object.hasOwn(INDICATOR_UNITS, unit) ? INDICATOR_UNITS[unit] : unit, str(i.note), num(cell.year), num(cell.value)];
        })),
        notes: [...notes([['Note', d.note], ['Countries', d.countriesAre]]), ['Changes', 'Indicator names and definitions are in OnNepal\'s words; the code is the World Bank\'s, and its own definition is the one that holds. Each row is the latest year with a figure for that country.']],
      };
    },
  },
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
