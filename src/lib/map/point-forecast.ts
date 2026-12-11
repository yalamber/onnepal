/**
 * A forecast for any spot on the map of Nepal ("weather anywhere"): now and
 * the next three days from Open-Meteo, for the grid cell the spot falls in
 * and adjusted by Open-Meteo to the spot's height. Pure: the request
 * addresses, the parser and the wording. The fetch is in /api/map/forecast.
 */
import { aqiLabel } from '@/lib/nepal-data';
import { weatherLabel } from '@/lib/open-data';
import { pointInNepal } from '@/lib/open-data-extra';

export interface ForecastCell {
  lat: number;
  lon: number;
  /** Height in metres, to the nearest 500; null when it is not known. */
  elevation: number | null;
  key: string;
}

export interface ForecastDay {
  date: string;
  code: number | null;
  maxC: number | null;
  minC: number | null;
  /** Rain and showers, mm: not the snow. */
  rainMm: number | null;
  snowCm: number | null;
  /** Greatest chance of rain or snow in the day, in percent. */
  chance: number | null;
  /** Strongest gust of the day, km/h. */
  gustKmh: number | null;
}

export interface PointForecast {
  lat: number;
  lon: number;
  /** The height the forecast is for: the spot's when it was known, else the model's own for the area. */
  elevationM: number | null;
  now: { tempC: number; code: number | null; windKmh: number | null; gustKmh: number | null } | null;
  days: ForecastDay[];
  aqi: number | null;
  /** When Open-Meteo was asked (ms). */
  fetchedAt: number;
}

/**
 * The cell a spot falls in: a tenth of a degree (about 11 km, the grid the
 * forecast models work on) and 500 m of height. Nearby clicks share a cell,
 * so they share one request. Null unless the cell touches Nepal.
 */
export function forecastCell(lat: number, lon: number, elevation: number | null | undefined): ForecastCell | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 26 || lat > 31 || lon < 79.5 || lon > 88.7) return null;
  const la = Math.round(lat * 10) / 10;
  const lo = Math.round(lon * 10) / 10;
  const touchesNepal = [[0, 0], [0.05, 0.05], [0.05, -0.05], [-0.05, 0.05], [-0.05, -0.05]].some(([dy, dx]) => pointInNepal(lo + dx, la + dy));
  if (!touchesNepal) return null;
  const el = elevation != null && Number.isFinite(elevation) ? Math.min(9000, Math.max(0, Math.round(elevation / 500) * 500)) : null;
  return { lat: la, lon: lo, elevation: el, key: `${la.toFixed(1)},${lo.toFixed(1)},${el ?? 'x'}` };
}

export function openMeteoUrls(cell: ForecastCell): { forecast: string; air: string } {
  const q = new URLSearchParams({
    latitude: String(cell.lat), longitude: String(cell.lon),
    current: 'temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m',
    // precipitation_sum counts snow as well, so rain is asked for by itself.
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,rain_sum,showers_sum,snowfall_sum,precipitation_probability_max,wind_gusts_10m_max',
    forecast_days: '3', timezone: 'Asia/Kathmandu',
  });
  if (cell.elevation != null) q.set('elevation', String(cell.elevation));
  return {
    forecast: `https://api.open-meteo.com/v1/forecast?${q}`,
    air: `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${cell.lat}&longitude=${cell.lon}&current=us_aqi`,
  };
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const at = (list: unknown, i: number): number | null => (Array.isArray(list) ? num(list[i]) : null);

/** Open-Meteo's two answers as one forecast; null when there are no days in it. */
export function parsePointForecast(cell: ForecastCell, forecast: unknown, air: unknown, fetchedAt: number): PointForecast | null {
  const f = forecast && typeof forecast === 'object' ? (forecast as Record<string, unknown>) : null;
  const daily = f?.daily && typeof f.daily === 'object' ? (f.daily as Record<string, unknown>) : null;
  const dates = Array.isArray(daily?.time) ? (daily.time as unknown[]).filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) : [];
  if (!daily || dates.length === 0) return null;
  const cur = f?.current && typeof f.current === 'object' ? (f.current as Record<string, unknown>) : null;
  const temp = num(cur?.temperature_2m);
  const a = air && typeof air === 'object' ? ((air as Record<string, unknown>).current as Record<string, unknown> | undefined) : undefined;
  return {
    lat: cell.lat, lon: cell.lon, elevationM: cell.elevation ?? num(f?.elevation),
    now: temp == null ? null : { tempC: temp, code: num(cur?.weather_code), windKmh: num(cur?.wind_speed_10m), gustKmh: num(cur?.wind_gusts_10m) },
    days: dates.slice(0, 3).map((date, i) => {
      const rain = at(daily.rain_sum, i);
      const showers = at(daily.showers_sum, i);
      return {
        date, code: at(daily.weather_code, i), maxC: at(daily.temperature_2m_max, i), minC: at(daily.temperature_2m_min, i),
        rainMm: rain == null && showers == null ? null : (rain ?? 0) + (showers ?? 0),
        snowCm: at(daily.snowfall_sum, i), chance: at(daily.precipitation_probability_max, i), gustKmh: at(daily.wind_gusts_10m_max, i),
      };
    }),
    aqi: num(a?.us_aqi),
    fetchedAt,
  };
}

/** "−4°": whole degrees with a true minus sign. */
const deg = (c: number) => `${Math.round(c) < 0 ? '−' : ''}${Math.abs(Math.round(c))}°`;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** Gusts worth a mention. */
const GUSTY = 40;

/** Now: only while the reading is fresh (a cached answer can be an hour old; older than that it is not "now"). */
export function nowSummary(f: PointForecast, now: number): string {
  if (!f.now || now - f.fetchedAt > 75 * 60_000) return '';
  const parts = [deg(f.now.tempC)];
  if (f.now.code != null) parts.push(lower(weatherLabel(f.now.code)));
  if (f.now.windKmh != null) parts.push(`wind ${Math.round(f.now.windKmh)} km/h`);
  if (f.now.gustKmh != null && f.now.gustKmh >= GUSTY) parts.push(`gusts to ${Math.round(f.now.gustKmh)} km/h`);
  if (f.aqi != null) parts.push(`air: US AQI ${Math.round(f.aqi)} (${aqiLabel(f.aqi).label}), modelled`);
  return parts.join(', ');
}

/**
 * One day in a line: the range; then what falls (snow from half a
 * centimetre, rain from a millimetre, both when there are both, and a
 * thunderstorm always named); then strong gusts.
 */
export function daySummary(d: ForecastDay): string {
  const range = d.minC != null && d.maxC != null ? `${deg(d.minC)} to ${deg(d.maxC)}` : d.maxC != null ? `up to ${deg(d.maxC)}` : d.minC != null ? `down to ${deg(d.minC)}` : '';
  const falls: string[] = [];
  if (d.rainMm != null && d.rainMm >= 1) falls.push(`rain, ${Math.round(d.rainMm)} mm`);
  if (d.snowCm != null && d.snowCm >= 0.5) falls.push(`snow, ${Math.max(1, Math.round(d.snowCm))} cm`);
  const storm = d.code != null && d.code >= 95;
  let wet = [storm ? 'thunderstorm' : '', falls.join(' and ')].filter(Boolean).join(', ');
  if (wet && falls.length && d.chance != null && d.chance >= 20) wet += ` (${Math.round(d.chance)}% chance)`;
  if (!wet && d.code != null) wet = lower(weatherLabel(d.code));
  const wind = d.gustKmh != null && d.gustKmh >= GUSTY ? `gusts to ${Math.round(d.gustKmh)} km/h` : '';
  return [range, wet, wind].filter(Boolean).join(', ');
}

const addDay = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Today's date in Nepal (YYYY-MM-DD). */
export function nepalToday(now: number): string {
  return new Date(now + (5 * 60 + 45) * 60_000).toISOString().slice(0, 10);
}

/** What to call a forecast day, by its date and not its place in the list; null for a day already past. */
export function dayName(date: string, today: string): string | null {
  if (date < today) return null;
  if (date === today) return 'Today';
  if (date === addDay(today, 1)) return 'Tomorrow';
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
}

/** The words under the forecast: what it is, how far to trust it, and whose data it is (the name is a link on the card). */
export function forecastNote(f: PointForecast): { text: string; credit: string; href: string } {
  const height = f.elevationM != null ? `, worked out for ${Math.round(f.elevationM).toLocaleString('en-US')} m` : '';
  return {
    text: `A model forecast for the area around this spot (about 11 km across)${height}. Passes and ridges can be far windier and snowier. Not an official forecast or warning.`,
    credit: 'Weather data by Open-Meteo.com (CC BY 4.0)',
    href: 'https://open-meteo.com/',
  };
}
