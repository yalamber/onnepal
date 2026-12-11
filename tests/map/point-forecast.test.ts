import { describe, test, expect } from 'vitest';
import { forecastCell, openMeteoUrls, parsePointForecast, daySummary, nowSummary, dayName } from '@/lib/map/point-forecast';
import { placeCardContent, QUICK_LAYERS } from '@/lib/map/place-card';
import { OVERLAYS } from '@/lib/map/overlays';

describe('forecastCell', () => {
  test('nearby clicks share one cell: a tenth of a degree and 250 m of height', () => {
    const a = forecastCell(28.2096, 83.9856, 827)!;
    const b = forecastCell(28.2412, 84.0301, 860)!;
    expect(a).toEqual({ lat: 28.2, lon: 84, elevation: 750, key: '28.2,84.0,750' });
    expect(b.key).toBe(a.key);
    expect(forecastCell(27.98, 86.92, 5364)!.key).toBe('28.0,86.9,5250');
  });
  test('without a height the cell still works', () => {
    expect(forecastCell(27.7, 85.3, null)!.key).toBe('27.7,85.3,x');
    expect(forecastCell(27.7, 85.3, Number.NaN)!.elevation).toBeNull();
  });
  test('only for the map of Nepal', () => {
    expect(forecastCell(35.68, 139.69, 40)).toBeNull();
    expect(forecastCell(Number.NaN, 85, 0)).toBeNull();
    expect(forecastCell(27.7, 85.3, 99999)!.elevation).toBe(9000);
    expect(forecastCell(26.5, 88.1, -40)!.elevation).toBe(0);
  });
  test('the request names the cell, the height and Nepal time, and nothing else', () => {
    const u = openMeteoUrls(forecastCell(28.2096, 83.9856, 827)!);
    expect(u.forecast).toContain('latitude=28.2&longitude=84');
    expect(u.forecast).toContain('elevation=750');
    expect(u.forecast).toContain('forecast_days=3');
    expect(u.forecast).toContain('timezone=Asia%2FKathmandu');
    expect(u.air).toContain('latitude=28.2&longitude=84');
    expect(openMeteoUrls(forecastCell(27.7, 85.3, null)!).forecast).not.toContain('elevation=');
  });
});

const WX = {
  elevation: 750,
  current: { temperature_2m: 18.4, weather_code: 2, wind_speed_10m: 6.2 },
  daily: {
    time: ['2026-12-12', '2026-12-13', '2026-12-14'],
    weather_code: [2, 63, 73],
    temperature_2m_max: [19.2, 15.1, 3.4],
    temperature_2m_min: [8.6, 9.9, -4.2],
    precipitation_sum: [0, 12.4, 6],
    snowfall_sum: [0, 0, 8.4],
    precipitation_probability_max: [5, 80, 65],
    wind_speed_10m_max: [9.1, 14, 31.6],
  },
};

describe('parsePointForecast', () => {
  const cell = forecastCell(28.2096, 83.9856, 827)!;
  test('now, three days and the air', () => {
    const f = parsePointForecast(cell, WX, { current: { us_aqi: 86 } })!;
    expect(f).toMatchObject({ lat: 28.2, lon: 84, elevationM: 750, aqi: 86, now: { tempC: 18.4, code: 2, windKmh: 6.2 } });
    expect(f.days).toHaveLength(3);
    expect(f.days[1]).toEqual({ date: '2026-12-13', code: 63, maxC: 15.1, minC: 9.9, rainMm: 12.4, snowCm: 0, chance: 80, windKmh: 14 });
  });
  test('a forecast with gaps keeps what it has; one with no days is no forecast', () => {
    const f = parsePointForecast(cell, { daily: { time: ['2026-12-12'], temperature_2m_max: [19.2] } }, null)!;
    expect(f.now).toBeNull();
    expect(f.aqi).toBeNull();
    expect(f.days[0]).toEqual({ date: '2026-12-12', code: null, maxC: 19.2, minC: null, rainMm: null, snowCm: null, chance: null, windKmh: null });
    expect(parsePointForecast(cell, { daily: { time: [] } }, null)).toBeNull();
    expect(parsePointForecast(cell, 'nope', null)).toBeNull();
    expect(parsePointForecast(cell, null, null)).toBeNull();
  });
});

describe('wording', () => {
  const f = parsePointForecast(forecastCell(28.2096, 83.9856, 827)!, WX, { current: { us_aqi: 86 } })!;
  test('now', () => {
    expect(nowSummary(f)).toBe('18°, partly cloudy, wind 6 km/h, air 86 (Moderate)');
    expect(nowSummary({ ...f, aqi: null })).toBe('18°, partly cloudy, wind 6 km/h');
    expect(nowSummary({ ...f, now: null })).toBe('');
  });
  test('a day: the range, and rain or snow only when there is some', () => {
    expect(daySummary(f.days[0])).toBe('9° to 19°, partly cloudy');
    expect(daySummary(f.days[1])).toBe('10° to 15°, rain, 12 mm (80% chance)');
    expect(daySummary(f.days[2])).toBe('−4° to 3°, snow, 8 cm (65% chance), wind to 32 km/h');
    expect(daySummary({ date: '2026-12-12', code: null, maxC: 19.2, minC: null, rainMm: null, snowCm: null, chance: null, windKmh: null })).toBe('up to 19°');
  });
  test('which day', () => {
    expect(dayName('2026-12-12', 0)).toBe('Today');
    expect(dayName('2026-12-13', 1)).toBe('Tomorrow');
    expect(dayName('2026-12-14', 2)).toBe('Monday');
  });
});

describe('placeCardContent', () => {
  test('a spot in Nepal is named by its local level, district and province, with the nearest town', () => {
    const c = placeCardContent({ lat: 28.2096, lng: 83.9856, admin: { name: 'Pokhara', type: 'Metropolitan City', district: 'Kaski', province: 'Gandaki' }, near: { slug: 'pokhara', name: 'Pokhara', km: 3 } });
    expect(c.title).toBe('Pokhara Metropolitan City');
    expect(c.subtitle).toBe('Kaski district, Gandaki Province');
    expect(c.rows).toEqual([['Nearest town', 'Pokhara, 3 km'], ['Elevation', '…'], ['Coordinates', '28.20960, 83.98560']]);
    expect(c.links).toEqual([{ href: '/city/pokhara', label: 'Pokhara page' }]);
  });
  test('right in a town, no distance; far from any, no town', () => {
    expect(placeCardContent({ lat: 27.7, lng: 85.3, admin: null, near: { slug: 'kathmandu', name: 'Kathmandu', km: 0 } }).rows[0]).toEqual(['Nearest town', 'Kathmandu']);
    const far = placeCardContent({ lat: 30.1, lng: 82.2, admin: { name: 'Namkha', type: 'Rural Municipality', district: 'Humla', province: 'Karnali' }, near: { slug: 'jumla', name: 'Jumla', km: 210 } });
    expect(far.rows.map((r) => r[0])).toEqual(['Elevation', 'Coordinates']);
    expect(far.links).toBeUndefined();
  });
  test('a spot with no local level under it', () => {
    expect(placeCardContent({ lat: 27.7, lng: 85.3, admin: undefined, near: null }).title).toBe('This spot');
    expect(placeCardContent({ lat: 25.6, lng: 85.1, admin: undefined, near: null }).title).toBe('Outside Nepal');
  });
});

describe('quick layer buttons', () => {
  test('each one switches a layer the map has, and none twice', () => {
    const keys = new Set(OVERLAYS.map((o) => o.key));
    for (const q of QUICK_LAYERS) expect(keys.has(q.key), q.key).toBe(true);
    expect(new Set(QUICK_LAYERS.map((q) => q.key)).size).toBe(QUICK_LAYERS.length);
    expect(QUICK_LAYERS.map((q) => q.label)).toEqual(['Treks', 'Peaks', 'Hospitals', 'Earthquakes', 'Fires', 'Air', 'Weather']);
  });
});
