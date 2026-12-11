/**
 * A forecast for any spot on the map of Nepal ("weather anywhere"): now and
 * the next three days from Open-Meteo, for the grid cell the spot falls in
 * and adjusted by Open-Meteo to the spot's height. Pure: the request
 * addresses, the parser and the wording. The fetch is in /api/map/forecast.
 */
import { aqiLabel } from '@/lib/nepal-data';
import { weatherLabel } from '@/lib/open-data';

export interface ForecastCell {
  lat: number;
  lon: number;
  /** Height in metres, to the nearest 250; null when it is not known. */
  elevation: number | null;
  key: string;
}

export interface ForecastDay {
  date: string;
  code: number | null;
  maxC: number | null;
  minC: number | null;
  rainMm: number | null;
  snowCm: number | null;
  /** Greatest chance of rain or snow in the day, in percent. */
  chance: number | null;
  windKmh: number | null;
}

export interface PointForecast {
  lat: number;
  lon: number;
  elevationM: number | null;
  now: { tempC: number; code: number | null; windKmh: number | null } | null;
  days: ForecastDay[];
  aqi: number | null;
}

/**
 * The cell a spot falls in: a tenth of a degree (about 11 km, the grid the
 * forecast models work on) and 250 m of height. Nearby clicks share a cell,
 * so they share one request. Null outside the map of Nepal.
 */
export function forecastCell(lat: number, lon: number, elevation: number | null | undefined): ForecastCell | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 26 || lat > 31 || lon < 79.5 || lon > 88.7) return null;
  const la = Math.round(lat * 10) / 10;
  const lo = Math.round(lon * 10) / 10;
  const el = elevation != null && Number.isFinite(elevation) ? Math.min(9000, Math.max(0, Math.round(elevation / 250) * 250)) : null;
  return { lat: la, lon: lo, elevation: el, key: `${la.toFixed(1)},${lo.toFixed(1)},${el ?? 'x'}` };
}

export function openMeteoUrls(cell: ForecastCell): { forecast: string; air: string } {
  const q = new URLSearchParams({
    latitude: String(cell.lat), longitude: String(cell.lon),
    current: 'temperature_2m,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,precipitation_probability_max,wind_speed_10m_max',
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
export function parsePointForecast(cell: ForecastCell, forecast: unknown, air: unknown): PointForecast | null {
  const f = forecast && typeof forecast === 'object' ? (forecast as Record<string, unknown>) : null;
  const daily = f?.daily && typeof f.daily === 'object' ? (f.daily as Record<string, unknown>) : null;
  const dates = Array.isArray(daily?.time) ? (daily.time as unknown[]).filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) : [];
  if (!daily || dates.length === 0) return null;
  const cur = f?.current && typeof f.current === 'object' ? (f.current as Record<string, unknown>) : null;
  const temp = num(cur?.temperature_2m);
  const a = air && typeof air === 'object' ? ((air as Record<string, unknown>).current as Record<string, unknown> | undefined) : undefined;
  return {
    lat: cell.lat, lon: cell.lon, elevationM: num(f?.elevation) ?? cell.elevation,
    now: temp == null ? null : { tempC: temp, code: num(cur?.weather_code), windKmh: num(cur?.wind_speed_10m) },
    days: dates.slice(0, 3).map((date, i) => ({
      date, code: at(daily.weather_code, i), maxC: at(daily.temperature_2m_max, i), minC: at(daily.temperature_2m_min, i),
      rainMm: at(daily.precipitation_sum, i), snowCm: at(daily.snowfall_sum, i), chance: at(daily.precipitation_probability_max, i), windKmh: at(daily.wind_speed_10m_max, i),
    })),
    aqi: num(a?.us_aqi),
  };
}

/** "−4°": whole degrees with a true minus sign. */
const deg = (c: number) => `${Math.round(c) < 0 ? '−' : ''}${Math.abs(Math.round(c))}°`;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function nowSummary(f: PointForecast): string {
  if (!f.now) return '';
  const parts = [deg(f.now.tempC)];
  if (f.now.code != null) parts.push(lower(weatherLabel(f.now.code)));
  if (f.now.windKmh != null) parts.push(`wind ${Math.round(f.now.windKmh)} km/h`);
  if (f.aqi != null) parts.push(`air ${Math.round(f.aqi)} (${aqiLabel(f.aqi).label})`);
  return parts.join(', ');
}

/** One day in a line: the range, then snow or rain when there is at least a centimetre or a millimetre, and wind when it is strong. */
export function daySummary(d: ForecastDay): string {
  const range = d.minC != null && d.maxC != null ? `${deg(d.minC)} to ${deg(d.maxC)}` : d.maxC != null ? `up to ${deg(d.maxC)}` : d.minC != null ? `down to ${deg(d.minC)}` : '';
  const chance = d.chance != null && d.chance >= 20 ? ` (${Math.round(d.chance)}% chance)` : '';
  const wet = d.snowCm != null && d.snowCm >= 1 ? `snow, ${Math.round(d.snowCm)} cm${chance}`
    : d.rainMm != null && d.rainMm >= 1 ? `rain, ${Math.round(d.rainMm)} mm${chance}`
      : d.code != null ? lower(weatherLabel(d.code)) : '';
  const wind = d.windKmh != null && d.windKmh >= 30 ? `wind to ${Math.round(d.windKmh)} km/h` : '';
  return [range, wet, wind].filter(Boolean).join(', ');
}

export function dayName(date: string, index: number): string {
  if (index === 0) return 'Today';
  if (index === 1) return 'Tomorrow';
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
}

export const FORECAST_NOTE = 'Forecast for this spot from Open-Meteo (CC BY 4.0): a model estimate, not an official warning.';
