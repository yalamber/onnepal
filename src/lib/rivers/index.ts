/**
 * River flow: what the numbers mean and how they are worded. The flows are
 * MODELLED (the Copernicus Global Flood Awareness System, GloFAS, read
 * through Open-Meteo's flood service): simulated discharge for a 5 km cell,
 * not a gauge reading, and nothing here is a flood warning. Whatever shows
 * them says so (`RIVERS_NOTE`) and points to the Department of Hydrology
 * and Meteorology for warnings (`OFFICIAL_FLOODS`).
 *
 * Days are the model's own, which are UTC days: the service can relabel
 * them for another time zone but does not recompute them, so asking for
 * Nepal's days only shifts every date by one. "Today" here is the UTC date.
 *
 * Every sentence about the days ahead says only what was tested: the
 * forecast against this stretch's typical yearly peak and against the
 * usual for the time of year. Nothing here says a river is safe.
 *
 * Pure: no fetching here (see fetch.ts), so the page, the JSON, the map and
 * the tests share one set of rules.
 */
import type { RiverPoint } from './points';

export const RIVERS_NOTE = 'Modelled flow for a 5 km stretch of river, from the Copernicus flood model (GloFAS): not a gauge reading and not a flood warning.';
export const OFFICIAL_FLOODS = { name: 'Department of Hydrology and Meteorology: river watch and flood bulletins', href: 'https://hydrology.gov.np/' };
/** The notice the Copernicus licence asks for wherever its data is shown or passed on. */
export const COPERNICUS_NOTICE = 'Contains modified Copernicus Emergency Management Service information. Neither the European Commission nor ECMWF is responsible for any use made of it.';

/** A day up to and including today. */
export interface RiverDay { date: string; flow: number }
/** A day still to come: the middle of the model's runs, and the highest of them. */
export interface RiverForecastDay { date: string; median: number; max: number }
export interface RiverFlow { id: string; days: RiverDay[]; forecast: RiverForecastDay[] }

/** What the model itself has had at this cell over a run of past years: the yardstick for "usual" and "high". */
export interface RiverNormal {
  /** The cell these were worked out for: they mean nothing for another. */
  lat: number;
  lon: number;
  /** Mean flow for each month, January first. */
  months: number[];
  /** The middle one of the years' highest daily means: about half of years go higher. */
  yearlyPeak: number;
  /** The highest daily mean in those years, and its year. */
  highest: number;
  highestYear: number;
}
export interface RiverNormals { from: number; to: number; points: Record<string, RiverNormal> }

const DAILY = 'river_discharge,river_discharge_median,river_discharge_max';
export const RIVER_PAST_DAYS = 30;
/** Today and the seven days after it. */
export const RIVER_FORECAST_DAYS = 8;
/** Fewer days ahead than this (an old answer, or a short one) is not a week's outlook. */
const OUTLOOK_MIN_DAYS = 5;

/** The model's day now: the UTC date. */
export const riverToday = (now: Date): string => now.toISOString().slice(0, 10);

/** One request for every point, in the model's own (UTC) days. */
export function riverFlowsUrl(points: RiverPoint[]): string {
  const q = new URLSearchParams({
    latitude: points.map((p) => p.lat).join(','), longitude: points.map((p) => p.lon).join(','),
    daily: DAILY, past_days: String(RIVER_PAST_DAYS), forecast_days: String(RIVER_FORECAST_DAYS), timezone: 'GMT',
  });
  return `https://flood-api.open-meteo.com/v1/flood?${q}`;
}

const numberAt = (list: unknown, i: number): number | null => {
  const v = Array.isArray(list) ? list[i] : null;
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
};

/**
 * The service's answer as flows per point. It answers in the order asked;
 * a point whose answer is for somewhere else (over 0.03° away), or has
 * under a week of days, is left out rather than shown wrong. Whether the
 * last day is recent enough to show is `isCurrent`'s to say.
 */
export function parseRiverFlows(points: RiverPoint[], json: unknown, today: string): RiverFlow[] {
  const list = Array.isArray(json) ? json : json && typeof json === 'object' ? [json] : [];
  const out: RiverFlow[] = [];
  points.forEach((p, i) => {
    const a = list[i] as { latitude?: unknown; longitude?: unknown; daily?: Record<string, unknown> } | undefined;
    if (!a || typeof a.latitude !== 'number' || typeof a.longitude !== 'number') return;
    if (Math.abs(a.latitude - p.lat) > 0.03 || Math.abs(a.longitude - p.lon) > 0.03) return;
    const time = Array.isArray(a.daily?.time) ? (a.daily.time as unknown[]) : [];
    const days: RiverDay[] = [];
    const forecast: RiverForecastDay[] = [];
    time.forEach((t, k) => {
      if (typeof t !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t)) return;
      const flow = numberAt(a.daily?.river_discharge, k);
      if (t <= today) {
        if (flow != null) days.push({ date: t, flow });
        return;
      }
      const top = numberAt(a.daily?.river_discharge_max, k);
      const median = numberAt(a.daily?.river_discharge_median, k) ?? flow ?? top;
      if (median == null) return;
      forecast.push({ date: t, median, max: Math.max(median, top ?? median) });
    });
    if (days.length >= 7) out.push({ id: p.id, days, forecast });
  });
  return out;
}

/** 1,400 m³/s, 506, 53, 6.9: three figures at most. */
export function formatFlow(m3s: number): string {
  if (m3s >= 1000) return (Math.round(m3s / 10) * 10).toLocaleString('en-US');
  const tenths = Math.round(m3s * 10) / 10;
  return tenths >= 10 ? String(Math.round(m3s)) : tenths.toFixed(1);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (date: string): string => MONTHS[Number(date.slice(5, 7)) - 1] ?? '';
/** 2026-12-14 → "14 December". */
export const dayAndMonth = (date: string): string => `${Number(date.slice(8, 10))} ${monthName(date)}`;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * The usual flow on a date: the monthly means joined up through the middle
 * of each month. A river's flow changes several-fold within June or
 * October; holding each month's mean from its first day to its last would
 * call the 1st of November "twice the usual" every year.
 */
export function usualOn(date: string, normal: RiverNormal | undefined): number | null {
  const m = Number(date.slice(5, 7)) - 1;
  const day = Number(date.slice(8, 10));
  if (!normal || normal.months.length !== 12 || !(m >= 0 && m < 12) || !(day >= 1)) return null;
  const inMonth = new Date(Date.UTC(Number(date.slice(0, 4)), m + 1, 0)).getUTCDate();
  const t = (day - 0.5) / inMonth; // 0 at the month's start, 1 at its end
  const here = normal.months[m];
  const other = t < 0.5 ? normal.months[(m + 11) % 12] : normal.months[(m + 1) % 12];
  const share = Math.abs(t - 0.5); // 0 in the middle of the month, 0.5 at either end
  const usual = here * (1 - share) + other * share;
  return usual > 0 ? usual : null;
}

export type VsUsual = 'far-below' | 'below' | 'usual' | 'above' | 'far-above';

/** A flow against the model's own usual for that time of year. */
export function vsUsual(flow: number, date: string, normal: RiverNormal | undefined): { level: VsUsual; ratio: number; usual: number; text: string } | null {
  const usual = usualOn(date, normal);
  if (usual == null) return null;
  const ratio = flow / usual;
  const level: VsUsual = ratio < 0.5 ? 'far-below' : ratio < 0.8 ? 'below' : ratio < 1.25 ? 'usual' : ratio < 2 ? 'above' : 'far-above';
  const text = {
    'far-below': 'less than half the usual for the time of year',
    below: 'below the usual for the time of year',
    usual: 'about the usual for the time of year',
    above: 'above the usual for the time of year',
    'far-above': 'more than twice the usual for the time of year',
  }[level];
  return { level, ratio, usual, text };
}

export type Trend = 'rising' | 'falling' | 'steady';

/** Against the day a week before the last one: a change of 15% either way is a rise or a fall. */
export function weekTrend(days: RiverDay[]): Trend | null {
  const last = days[days.length - 1];
  const then = last ? days.find((d) => daysBetween(d.date, last.date) === 7) : undefined;
  if (!last || !then || then.flow <= 0) return null;
  const change = last.flow / then.flow;
  return change >= 1.15 ? 'rising' : change <= 0.85 ? 'falling' : 'steady';
}
export const trendWords = (t: Trend): string => (t === 'steady' ? 'steady over the week' : `${t} over the week`);

/** `rise` is a jump for the season that is still far below a flood-sized flow; the others are against the yearly peak. */
export type OutlookLevel = 'quiet' | 'rise' | 'watch' | 'high' | 'very-high';

const times = (ratio: number) => (ratio >= 10 ? `${Math.round(ratio)} times` : `${(Math.round(ratio * 10) / 10).toString().replace(/\.0$/, '')} times`);

/**
 * The days ahead against the model's own past at this cell. "High" needs
 * the middle of the model's runs to reach the typical year's peak; when
 * only the highest run does, it is said as a possibility. Short of that, a
 * forecast at twice the usual for the time of year is still said. The
 * quiet sentence states what was tested and no more. These are the model's
 * marks, not danger levels set at a gauge.
 */
export function outlook(forecast: RiverForecastDay[], normal: RiverNormal | undefined, years?: { from: number; to: number }): { level: OutlookLevel; text: string } | null {
  if (!normal || forecast.length < OUTLOOK_MIN_DAYS || !(normal.yearlyPeak > 0)) return null;
  const top = (pick: (d: RiverForecastDay) => number) => forecast.reduce((a, d) => (pick(d) > pick(a) ? d : a));
  const middle = top((d) => d.median);
  const highest = top((d) => d.max);
  const record = `${years ? `${years.from} to ${years.to}` : 'its record'}: ${formatFlow(normal.highest)} m³/s`;
  const peak = `this stretch's typical yearly peak (${formatFlow(normal.yearlyPeak)} m³/s)`;
  if (middle.median >= normal.highest) {
    return { level: 'very-high', text: `The forecast for ${dayAndMonth(middle.date)}, about ${formatFlow(middle.median)} m³/s, is above anything the model has for this stretch (${record}).` };
  }
  if (middle.median >= normal.yearlyPeak) {
    return { level: 'high', text: `Forecast to reach about ${formatFlow(middle.median)} m³/s on ${dayAndMonth(middle.date)}: at or above ${peak}.` };
  }
  if (highest.max >= normal.highest) {
    return { level: 'watch', text: `Most of the model's runs stay lower, but the highest reaches ${formatFlow(highest.max)} m³/s on ${dayAndMonth(highest.date)}: above anything the model has for this stretch (${record}).` };
  }
  if (highest.max >= normal.yearlyPeak) {
    return { level: 'watch', text: `Most of the model's runs stay lower, but the highest reaches ${formatFlow(highest.max)} m³/s on ${dayAndMonth(highest.date)}: at or above ${peak}.` };
  }
  const usualMiddle = usualOn(middle.date, normal);
  if (usualMiddle && middle.median >= 2 * usualMiddle) {
    return { level: 'rise', text: `Forecast to reach about ${formatFlow(middle.median)} m³/s on ${dayAndMonth(middle.date)}, ${times(middle.median / usualMiddle)} the usual for the time of year, though below ${peak}.` };
  }
  const usualHighest = usualOn(highest.date, normal);
  if (usualHighest && highest.max >= 2 * usualHighest) {
    return { level: 'rise', text: `The highest of the model's runs reaches ${formatFlow(highest.max)} m³/s on ${dayAndMonth(highest.date)}, ${times(highest.max / usualHighest)} the usual for the time of year; most stay near ${formatFlow(forecast.find((d) => d.date === highest.date)!.median)} m³/s. Below ${peak}.` };
  }
  return { level: 'quiet', text: `The forecast stays under twice the usual for the time of year, and below ${peak}.` };
}

export interface RiverSummary {
  id: string;
  date: string;
  flow: number;
  /** "505 m³/s, about the usual for the time of year, steady over the week" */
  line: string;
  usual: ReturnType<typeof vsUsual>;
  trend: Trend | null;
  outlook: ReturnType<typeof outlook>;
}

export function summarise(flow: RiverFlow, normals: RiverNormals | null | undefined): RiverSummary {
  const today = flow.days[flow.days.length - 1];
  const normal = normals?.points[flow.id];
  const usual = vsUsual(today.flow, today.date, normal);
  const trend = weekTrend(flow.days);
  const parts = [`${formatFlow(today.flow)} m³/s`];
  if (usual) parts.push(usual.text);
  if (trend) parts.push(trendWords(trend));
  return { id: flow.id, date: today.date, flow: today.flow, line: parts.join(', '), usual, trend, outlook: outlook(flow.forecast, normal, normals ?? undefined) };
}

/** Is the answer still worth showing as "now"? The model runs daily; a last day over two days back is stale. */
export function isCurrent(flow: RiverFlow, today: string): boolean {
  const last = flow.days[flow.days.length - 1]?.date;
  return !!last && daysBetween(last, today) <= 2;
}

/**
 * A stored answer as it stands on a later day: the days that were forecast
 * and have since passed are no longer "ahead" (nor are they measurements,
 * so they do not join the past either).
 */
export function asOf(flow: RiverFlow, today: string): RiverFlow {
  return { ...flow, forecast: flow.forecast.filter((d) => d.date > today) };
}
