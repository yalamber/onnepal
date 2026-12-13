import { describe, test, expect } from 'vitest';
import { forecastCell, openMeteoUrls, parsePointForecast, daySummary, nowSummary, dayName, nepalToday, forecastNote } from '@/lib/map/point-forecast';
import { placeCardContent, nearestEssentials, declutter, QUICK_LAYERS } from '@/lib/map/place-card';
import { OVERLAYS } from '@/lib/map/overlays';

describe('forecastCell', () => {
  test('nearby clicks share one cell: a tenth of a degree and 500 m of height', () => {
    const a = forecastCell(28.2096, 83.9856, 827)!;
    const b = forecastCell(28.2412, 84.0301, 1190)!;
    expect(a).toEqual({ lat: 28.2, lon: 84, elevation: 1000, key: '28.2,84.0,1000' });
    expect(b.key).toBe(a.key);
    expect(forecastCell(27.98, 86.92, 5364)!.key).toBe('28.0,86.9,5500');
  });
  test('without a height the cell still works', () => {
    expect(forecastCell(27.7, 85.3, null)!.key).toBe('27.7,85.3,x');
    expect(forecastCell(27.7, 85.3, Number.NaN)!.elevation).toBeNull();
  });
  test('only cells that touch Nepal', () => {
    expect(forecastCell(35.68, 139.69, 40)).toBeNull(); // Tokyo
    expect(forecastCell(26.72, 88.43, 120)).toBeNull(); // Siliguri, India
    expect(forecastCell(28.65, 87.12, 4300)).toBeNull(); // Tingri, Tibet
    expect(forecastCell(26.66, 87.27, 70)).not.toBeNull(); // Biratnagar, by the border
    expect(forecastCell(Number.NaN, 85, 0)).toBeNull();
    expect(forecastCell(27.7, 85.3, 99999)!.elevation).toBe(9000);
    expect(forecastCell(27.7, 85.3, -40)!.elevation).toBe(0);
  });
  test('odd input cannot make new cells', () => {
    const keys = new Set([1e-9, -0, 0.04, 249.9, 0.0001].map((e) => forecastCell(27.7 + e / 1e6, 85.3, e)!.key));
    expect(keys).toEqual(new Set(['27.7,85.3,0']));
    expect(forecastCell(Number.POSITIVE_INFINITY, 85.3, 0)).toBeNull();
  });
  test('the request asks for rain apart from snow, gusts, the cell, the height and Nepal time', () => {
    const u = openMeteoUrls(forecastCell(28.2096, 83.9856, 827)!);
    expect(u.forecast).toContain('latitude=28.2&longitude=84');
    expect(u.forecast).toContain('elevation=1000');
    expect(u.forecast).toContain('forecast_days=3');
    expect(u.forecast).toContain('timezone=Asia%2FKathmandu');
    for (const field of ['rain_sum', 'showers_sum', 'snowfall_sum', 'wind_gusts_10m_max', 'wind_gusts_10m']) expect(u.forecast, field).toContain(field);
    expect(u.forecast).not.toContain('precipitation_sum');
    expect(u.air).toContain('latitude=28.2&longitude=84');
    expect(openMeteoUrls(forecastCell(27.7, 85.3, null)!).forecast).not.toContain('elevation=');
  });
});

const T0 = Date.UTC(2026, 11, 12, 3, 0, 0);
const WX = {
  elevation: 760,
  current: { temperature_2m: 18.4, weather_code: 2, wind_speed_10m: 6.2, wind_gusts_10m: 14 },
  daily: {
    time: ['2026-12-12', '2026-12-13', '2026-12-14'],
    weather_code: [2, 63, 73],
    temperature_2m_max: [19.2, 15.1, 3.4],
    temperature_2m_min: [8.6, 9.9, -4.2],
    rain_sum: [0, 10.4, 0],
    showers_sum: [0, 2, 0],
    snowfall_sum: [0, 0, 8.4],
    precipitation_probability_max: [5, 80, 65],
    wind_gusts_10m_max: [19.1, 24, 71.6],
  },
};

describe('parsePointForecast', () => {
  const cell = forecastCell(28.2096, 83.9856, 827)!;
  test('now, three days and the air', () => {
    const f = parsePointForecast(cell, WX, { current: { us_aqi: 86 } }, T0)!;
    expect(f).toMatchObject({ lat: 28.2, lon: 84, elevationM: 1000, aqi: 86, fetchedAt: T0, now: { tempC: 18.4, code: 2, windKmh: 6.2, gustKmh: 14 } });
    expect(f.days).toHaveLength(3);
    expect(f.days[1]).toEqual({ date: '2026-12-13', code: 63, maxC: 15.1, minC: 9.9, rainMm: 12.4, snowCm: 0, chance: 80, gustKmh: 24 });
  });
  test('with no height given, the forecast says which height the model used', () => {
    expect(parsePointForecast(forecastCell(28.2096, 83.9856, null)!, WX, null, T0)!.elevationM).toBe(760);
  });
  test('a forecast with gaps keeps what it has; one with no days is no forecast', () => {
    const f = parsePointForecast(cell, { daily: { time: ['2026-12-12'], temperature_2m_max: [19.2] } }, null, T0)!;
    expect(f.now).toBeNull();
    expect(f.aqi).toBeNull();
    expect(f.days[0]).toEqual({ date: '2026-12-12', code: null, maxC: 19.2, minC: null, rainMm: null, snowCm: null, chance: null, gustKmh: null });
    expect(parsePointForecast(cell, { daily: { time: [] } }, null, T0)).toBeNull();
    expect(parsePointForecast(cell, 'nope', null, T0)).toBeNull();
    expect(parsePointForecast(cell, null, null, T0)).toBeNull();
  });
});

describe('wording', () => {
  const f = parsePointForecast(forecastCell(28.2096, 83.9856, 827)!, WX, { current: { us_aqi: 86 } }, T0)!;
  const day = (over: Record<string, unknown>) => ({ date: '2026-12-12', code: null, maxC: null, minC: null, rainMm: null, snowCm: null, chance: null, gustKmh: null, ...over });
  test('now, while it is fresh', () => {
    expect(nowSummary(f, T0)).toBe('18°, partly cloudy, wind 6 km/h, air: US AQI 86 (Moderate), modelled');
    expect(nowSummary({ ...f, aqi: null }, T0)).toBe('18°, partly cloudy, wind 6 km/h');
    expect(nowSummary({ ...f, aqi: null, now: { ...f.now!, gustKmh: 46 } }, T0)).toBe('18°, partly cloudy, wind 6 km/h, gusts to 46 km/h');
    expect(nowSummary({ ...f, now: null }, T0)).toBe('');
    expect(nowSummary(f, T0 + 2 * 3_600_000)).toBe(''); // an answer from two hours ago is not "now"
  });
  test('a day: the range, then what falls', () => {
    expect(daySummary(f.days[0])).toBe('9° to 19°, partly cloudy');
    expect(daySummary(f.days[1])).toBe('10° to 15°, rain, 12 mm (80% chance)');
    expect(daySummary(f.days[2])).toBe('−4° to 3°, snow, 8 cm (65% chance), gusts to 72 km/h');
    expect(daySummary(day({ maxC: 19.2 }))).toBe('up to 19°');
    expect(daySummary(day({}))).toBe('');
  });
  test('snow on a freezing day is never called rain', () => {
    // Thorong La, 12 Dec 2026: 0.91 cm of snow, no rain, −28° to −14°
    expect(daySummary(day({ minC: -28, maxC: -14, rainMm: 0, snowCm: 0.91, chance: 30, code: 71 }))).toBe('−28° to −14°, snow, 1 cm (30% chance)');
  });
  test('rain and snow on the same day are both said; a thunderstorm is always named', () => {
    expect(daySummary(day({ minC: 1, maxC: 6, rainMm: 40, snowCm: 1.4, chance: 90, code: 73 }))).toBe('1° to 6°, rain, 40 mm and snow, 1 cm (90% chance)');
    expect(daySummary(day({ minC: 18, maxC: 27, rainMm: 12, snowCm: 0, chance: 70, code: 95 }))).toBe('18° to 27°, thunderstorm, rain, 12 mm (70% chance)');
    expect(daySummary(day({ minC: 18, maxC: 27, rainMm: 0, snowCm: 0, chance: 10, code: 96 }))).toBe('18° to 27°, thunderstorm');
  });
  test('gusts are mentioned from 40 km/h; the gentle 10 m wind is not passed off as the wind on a pass', () => {
    expect(daySummary(day({ minC: -20, maxC: -10, gustKmh: 70, code: 1 }))).toBe('−20° to −10°, partly cloudy, gusts to 70 km/h');
    expect(daySummary(day({ minC: 10, maxC: 20, gustKmh: 39, code: 0 }))).toBe('10° to 20°, clear');
  });
  test('a day is named by its date, and a day already past is not shown', () => {
    expect(dayName('2026-12-12', '2026-12-12')).toBe('Today');
    expect(dayName('2026-12-13', '2026-12-12')).toBe('Tomorrow');
    expect(dayName('2026-12-14', '2026-12-12')).toBe('Monday');
    expect(dayName('2026-12-12', '2026-12-13')).toBeNull(); // a forecast kept overnight
    expect(dayName('2026-12-13', '2026-12-13')).toBe('Today');
    expect(nepalToday(Date.UTC(2026, 11, 12, 18, 14))).toBe('2026-12-12');
    expect(nepalToday(Date.UTC(2026, 11, 12, 18, 15))).toBe('2026-12-13');
  });
  test('the note says what the forecast is, for what height, and whose data it is', () => {
    const n = forecastNote(f);
    expect(n.text).toContain('about 11 km');
    expect(n.text).toContain('1,000 m');
    expect(n.text).toContain('Not an official forecast or warning');
    expect(n.credit).toBe('Weather data by Open-Meteo.com (CC BY 4.0)');
    expect(n.href).toBe('https://open-meteo.com/');
    expect(forecastNote({ ...f, elevationM: null }).text).not.toContain(' m.');
  });
});

describe('placeCardContent', () => {
  test('a spot in Nepal is named by its local level, district and province, with the nearest town', () => {
    const c = placeCardContent({ lat: 28.2096, lng: 83.9856, admin: { name: 'Pokhara', type: 'Metropolitan City', district: 'Kaski', province: 'Gandaki' }, near: { slug: 'pokhara', name: 'Pokhara', km: 3 } });
    expect(c.title).toBe('Pokhara Metropolitan City');
    expect(c.subtitle).toBe('Kaski district, Gandaki Province');
    expect(c.rows).toEqual([['Nearest town', 'Pokhara, 3 km'], ['Elevation', '…'], ['Coordinates', '28.20960, 83.98560']]);
    expect(c.links).toEqual([{ href: '/city/pokhara', label: 'Pokhara page' }, { href: '/district/kaski', label: 'Kaski district' }]);
  });
  test('right in a town, no distance; far from any, no town', () => {
    expect(placeCardContent({ lat: 27.7, lng: 85.3, admin: null, near: { slug: 'kathmandu', name: 'Kathmandu', km: 0 } }).rows[0]).toEqual(['Nearest town', 'Kathmandu']);
    const far = placeCardContent({ lat: 30.1, lng: 82.2, admin: { name: 'Namkha', type: 'Rural Municipality', district: 'Humla', province: 'Karnali' }, near: { slug: 'jumla', name: 'Jumla', km: 210 } });
    expect(far.rows.map((r) => r[0])).toEqual(['Elevation', 'Coordinates']);
    // No town to link, but the district has a page.
    expect(far.links).toEqual([{ href: '/district/humla', label: 'Humla district' }]);
    expect(placeCardContent({ lat: 27.0, lng: 80.0, admin: null, near: null }).links).toBeUndefined(); // outside Nepal: nothing to link
  });
  test('where the local level is not known (zoomed far out, or inside a national park), the district names the spot', () => {
    const c = placeCardContent({ lat: 27.5, lng: 84.4, admin: null, district: { name: 'Chitwan', province: 'Bagmati' }, near: null });
    expect(c.title).toBe('Chitwan district');
    expect(c.subtitle).toBe('Bagmati Province');
    expect(c.links).toEqual([{ href: '/district/chitwan', label: 'Chitwan district' }]); // another spelling's address leads to the page
  });
  test('a spot in Nepal with nothing under it, and a spot over the border', () => {
    expect(placeCardContent({ lat: 27.7, lng: 85.3, admin: undefined, near: null }).title).toBe('This spot');
    // Darjeeling: no Nepali town is "near" a spot in another country
    const out = placeCardContent({ lat: 27.04, lng: 88.26, admin: undefined, near: { slug: 'ilam', name: 'Ilam', km: 36 } });
    expect(out.title).toBe('Outside Nepal');
    expect(out.rows.map((r) => r[0])).toEqual(['Elevation', 'Coordinates']);
    expect(out.links).toBeUndefined();
  });
});

describe('quick layer buttons', () => {
  test('each one switches a layer the map has, and none twice', () => {
    const keys = new Set(OVERLAYS.map((o) => o.key));
    for (const q of QUICK_LAYERS) expect(keys.has(q.key), q.key).toBe(true);
    expect(new Set(QUICK_LAYERS.map((q) => q.key)).size).toBe(QUICK_LAYERS.length);
    expect(QUICK_LAYERS.map((q) => q.label)).toEqual(["What's on", 'News', 'Treks', 'Peaks', 'Sights', 'Hospitals', 'Petrol', 'Banks & ATMs', 'Pharmacies', 'Earthquakes', 'Fires', 'Air', 'Weather', 'Recent rain']);
  });
});

describe('nearestEssentials', () => {
  const here = { lat: 28.2096, lng: 83.9856 };
  const f = (kind: string, name: string | null, lat: number, lng: number) => ({ kind, name, lat, lng });
  const rows = nearestEssentials(here, [
    f('hospital', 'Manipal Teaching Hospital', 28.2400, 83.9980),
    f('hospital', 'Gandaki Hospital', 28.2140, 83.9920), // nearer
    f('clinic', 'A clinic right here', 28.2097, 83.9857), // clinics are not what "nearest hospital" means
    f('fuel', null, 28.2000, 83.9856),
    f('atm', 'Nabil ATM', 28.2096, 83.9900),
    f('bank', 'Far Bank', 28.5, 84.4),
    f('pharmacy', 'Janata Pharmacy', 28.2196, 83.9856),
    f('police', 'Too far to list', 29.4, 83.9856),
  ]);
  test('the nearest of each kind, with how far and which way', () => {
    expect(rows).toEqual([
      ['Hospital', 'Gandaki Hospital, 800 m NE'],
      ['Petrol pump', '1.1 km S'],
      ['Cash machine', 'Nabil ATM, 430 m E'],
      ['Pharmacy', 'Janata Pharmacy, 1.1 km N'],
    ]);
  });
  test('a bank stands in when there is no cash machine nearer', () => {
    expect(nearestEssentials(here, [f('bank', 'Nabil Bank', 28.2096, 83.9900)])).toEqual([['Bank', 'Nabil Bank, 430 m E']]);
  });
  test('distances read naturally at the joins', () => {
    const at = (dLat: number) => nearestEssentials(here, [f('fuel', null, here.lat + dLat, here.lng)])[0][1];
    expect(at(0.008975)).toBe('1.0 km N'); // 998 m: not "1000 m"
    expect(at(0.0896)).toBe('10 km N'); // 9.96 km: not "10.0 km"
    expect(at(0.00004)).toBe('10 m N');
  });
  test('nothing loaded, nothing claimed', () => {
    expect(nearestEssentials(here, [])).toEqual([]);
  });
});

describe('declutter', () => {
  test('pins that would overlap give way to the ones before them', () => {
    expect(declutter([[100, 100], [120, 110], [300, 100], [305, 140], [100, 160]], 50)).toEqual([true, false, true, false, true]);
  });
  test('far apart, all are shown; none, none', () => {
    expect(declutter([[0, 0], [200, 0], [0, 200]], 50)).toEqual([true, true, true]);
    expect(declutter([], 50)).toEqual([]);
  });
});
