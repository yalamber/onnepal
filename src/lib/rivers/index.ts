/**
 * River flow: what the numbers mean and how they are worded. The flows are
 * MODELLED (the Copernicus Global Flood Awareness System, GloFAS, read
 * through Open-Meteo's flood service): simulated discharge for a 5 km cell,
 * not a gauge reading, and nothing here is a flood warning. Whatever shows
 * them says so (`RIVERS_NOTE`) and points to the Department of Hydrology
 * and Meteorology for warnings (`OFFICIAL_FLOODS`).
 *
 * Pure: no fetching here (see fetch.ts), so the page, the JSON, the map and
 * the tests share one set of rules.
 */
import type { RiverPoint } from './points';

export const RIVERS_NOTE = 'Modelled flow for a 5 km stretch of river, from the Copernicus flood model (GloFAS): not a gauge reading and not a flood warning.';
export const OFFICIAL_FLOODS = { name: 'Department of Hydrology and Meteorology: river watch and flood bulletins', href: 'https://hydrology.gov.np/' };

/** A day up to and including today. */
export interface RiverDay { date: string; flow: number }
/** A day still to come: the middle of the model's runs, and the highest of them. */
export interface RiverForecastDay { date: string; median: number; max: number }
export interface RiverFlow { id: string; days: RiverDay[]; forecast: RiverForecastDay[] }

/** What the model itself has had at this cell over a run of past years: the yardstick for "usual" and "high". */
export interface RiverNormal {
  /** Mean flow for each month, January first. */
  months: number[];
  /** The middle one of the years' highest days: a flow reached in about one year in two. */
  yearlyPeak: number;
  /** The highest day in those years, and its year. */
  highest: number;
  highestYear: number;
}
export interface RiverNormals { from: number; to: number; points: Record<string, RiverNormal> }

const DAILY = 'river_discharge,river_discharge_median,river_discharge_max';
export const RIVER_PAST_DAYS = 30;
export const RIVER_FORECAST_DAYS = 8;

/** One request for every point. Dates are Nepal's. */
export function riverFlowsUrl(points: RiverPoint[]): string {
  const q = new URLSearchParams({
    latitude: points.map((p) => p.lat).join(','), longitude: points.map((p) => p.lon).join(','),
    daily: DAILY, past_days: String(RIVER_PAST_DAYS), forecast_days: String(RIVER_FORECAST_DAYS), timezone: 'Asia/Kathmandu',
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
      const median = numberAt(a.daily?.river_discharge_median, k) ?? flow;
      if (median == null) return;
      forecast.push({ date: t, median, max: Math.max(median, numberAt(a.daily?.river_discharge_max, k) ?? median) });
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

export type VsUsual = 'far-below' | 'below' | 'usual' | 'above' | 'far-above';

/** Today's flow against the model's own mean for the month. */
export function vsUsual(flow: number, date: string, normal: RiverNormal | undefined): { level: VsUsual; ratio: number; text: string } | null {
  const usual = normal?.months[Number(date.slice(5, 7)) - 1];
  if (!usual || usual <= 0) return null;
  const ratio = flow / usual;
  const month = monthName(date);
  const level: VsUsual = ratio < 0.5 ? 'far-below' : ratio < 0.8 ? 'below' : ratio < 1.25 ? 'usual' : ratio < 2 ? 'above' : 'far-above';
  const text = {
    'far-below': `less than half the usual for ${month}`,
    below: `below the usual for ${month}`,
    usual: `about the usual for ${month}`,
    above: `above the usual for ${month}`,
    'far-above': `more than twice the usual for ${month}`,
  }[level];
  return { level, ratio, text };
}

export type Trend = 'rising' | 'falling' | 'steady';

/** Against a week ago: a change of 15% either way is a rise or a fall. */
export function weekTrend(days: RiverDay[]): Trend | null {
  if (days.length < 8) return null;
  const now = days[days.length - 1].flow;
  const then = days[days.length - 8].flow;
  if (then <= 0) return null;
  const change = now / then;
  return change >= 1.15 ? 'rising' : change <= 0.85 ? 'falling' : 'steady';
}

export type OutlookLevel = 'quiet' | 'watch' | 'high' | 'very-high';

/**
 * The days ahead against the model's own high flows at this cell. "High"
 * needs the middle of the model's runs to get there; when only the highest
 * run does, it is said as a possibility. These are the model's marks, not
 * danger levels set at a gauge.
 */
export function outlook(forecast: RiverForecastDay[], normal: RiverNormal | undefined, years?: { from: number; to: number }): { level: OutlookLevel; text: string } | null {
  if (!normal || forecast.length === 0 || !(normal.yearlyPeak > 0)) return null;
  const top = (pick: (d: RiverForecastDay) => number) => forecast.reduce((a, d) => (pick(d) > pick(a) ? d : a));
  const middle = top((d) => d.median);
  const highest = top((d) => d.max);
  const span = years ? ` (${years.from} to ${years.to})` : '';
  if (middle.median >= normal.highest) {
    return { level: 'very-high', text: `The forecast for ${dayAndMonth(middle.date)}, about ${formatFlow(middle.median)} m³/s, is above anything the model has for this stretch${span}.` };
  }
  if (middle.median >= normal.yearlyPeak) {
    return { level: 'high', text: `Forecast to reach about ${formatFlow(middle.median)} m³/s on ${dayAndMonth(middle.date)}: as high as this stretch gets in a typical year.` };
  }
  if (highest.max >= normal.yearlyPeak) {
    return { level: 'watch', text: `Most of the model's runs stay lower, but the highest reaches ${formatFlow(highest.max)} m³/s on ${dayAndMonth(highest.date)}: as high as this stretch gets in a typical year.` };
  }
  return { level: 'quiet', text: 'Nothing out of the ordinary in the next week’s forecast.' };
}

export interface RiverSummary {
  id: string;
  date: string;
  flow: number;
  /** "506 m³/s, about the usual for December, steady" */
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
  if (trend) parts.push(trend === 'steady' ? 'steady over the week' : `${trend} over the week`);
  return { id: flow.id, date: today.date, flow: today.flow, line: parts.join(', '), usual, trend, outlook: outlook(flow.forecast, normal, normals ?? undefined) };
}

/** Is the answer still worth showing as "today"? The model runs daily; two days is stale. */
export function isCurrent(flow: RiverFlow, today: string): boolean {
  const last = flow.days[flow.days.length - 1]?.date;
  if (!last) return false;
  return (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${last}T00:00:00Z`)) / 86_400_000 <= 2;
}
