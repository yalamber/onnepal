/**
 * More open datasets: NOC fuel prices, Nepal-wide weather + air (Open-Meteo),
 * World Bank indicators, and NASA FIRMS fire hotspots. Same contract as
 * open-data.ts: pure parsers (unit-tested) + fetchers that never throw and
 * return null/[] on failure, so a dead upstream keeps the last good snapshot.
 */

import { NEPAL_CITIES, cityCoords } from '@/lib/nepal-cities';

const UA = { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com/about)' };

function withTimeout(ms = 8000): { signal: AbortSignal } {
  return { signal: AbortSignal.timeout(ms) };
}

// ---- Nepal border ------------------------------------------------------------

/**
 * Nepal's outline, [lon, lat], from Natural Earth 1:50m admin-0 (public
 * domain). ~1–2 km precision: plenty for "is this hotspot in Nepal?".
 */
const NEPAL_RING: ReadonlyArray<readonly [number, number]> = [[88.11,27.871],[88.15,27.843],[88.154,27.799],[88.147,27.749],[88.106,27.642],[88.068,27.567],[88.024,27.409],[87.984,27.134],[87.993,27.086],[88.111,26.928],[88.157,26.807],[88.162,26.725],[88.112,26.586],[88.055,26.43],[88.027,26.395],[87.995,26.382],[87.849,26.437],[87.749,26.429],[87.633,26.399],[87.513,26.405],[87.414,26.423],[87.287,26.36],[87.167,26.394],[87.09,26.433],[87.038,26.542],[87.016,26.555],[86.763,26.442],[86.701,26.435],[86.544,26.496],[86.414,26.556],[86.366,26.574],[86.242,26.598],[86.129,26.612],[86.007,26.649],[85.856,26.6],[85.795,26.604],[85.737,26.64],[85.707,26.713],[85.7,26.782],[85.648,26.829],[85.568,26.84],[85.456,26.797],[85.293,26.741],[85.24,26.75],[85.192,26.767],[85.174,26.782],[85.152,26.847],[85.125,26.861],[85.087,26.863],[85.02,26.879],[84.937,26.927],[84.685,27.041],[84.654,27.092],[84.655,27.204],[84.641,27.25],[84.61,27.299],[84.481,27.348],[84.23,27.428],[84.091,27.491],[84.025,27.462],[83.897,27.435],[83.829,27.378],[83.747,27.396],[83.552,27.456],[83.447,27.465],[83.384,27.445],[83.369,27.41],[83.29,27.371],[83.214,27.402],[83.064,27.445],[82.933,27.468],[82.733,27.519],[82.711,27.597],[82.677,27.673],[82.63,27.687],[82.451,27.672],[82.288,27.757],[82.112,27.865],[82.037,27.901],[81.988,27.914],[81.945,27.899],[81.897,27.874],[81.853,27.867],[81.757,27.914],[81.636,27.98],[81.486,28.062],[81.311,28.176],[81.239,28.241],[81.206,28.289],[81.169,28.335],[81.017,28.41],[80.896,28.469],[80.751,28.54],[80.726,28.554],[80.671,28.596],[80.587,28.65],[80.518,28.665],[80.496,28.636],[80.479,28.605],[80.419,28.612],[80.325,28.666],[80.227,28.723],[80.15,28.776],[80.071,28.83],[80.052,28.87],[80.085,28.994],[80.13,29.1],[80.17,29.124],[80.233,29.195],[80.256,29.318],[80.255,29.423],[80.317,29.572],[80.402,29.73],[80.549,29.9],[80.613,29.956],[80.684,29.994],[80.82,30.119],[80.848,30.14],[80.908,30.172],[80.966,30.18],[81.01,30.165],[81.056,30.099],[81.11,30.037],[81.177,30.04],[81.255,30.093],[81.417,30.338],[81.642,30.387],[81.855,30.362],[82.043,30.327],[82.099,30.245],[82.135,30.159],[82.159,30.115],[82.221,30.064],[82.487,29.942],[82.641,29.831],[82.854,29.683],[83.014,29.618],[83.155,29.613],[83.235,29.555],[83.355,29.439],[83.457,29.306],[83.583,29.184],[83.671,29.188],[83.79,29.227],[83.936,29.279],[84.022,29.254],[84.101,29.22],[84.128,29.156],[84.176,29.036],[84.229,28.912],[84.312,28.868],[84.411,28.804],[84.465,28.753],[84.651,28.66],[84.677,28.622],[84.714,28.596],[84.759,28.579],[84.797,28.56],[84.855,28.554],[85.069,28.61],[85.126,28.603],[85.159,28.592],[85.16,28.572],[85.121,28.484],[85.089,28.372],[85.122,28.316],[85.212,28.293],[85.411,28.276],[85.678,28.277],[85.759,28.221],[85.84,28.135],[85.922,27.99],[85.954,27.928],[85.995,27.91],[86.064,27.935],[86.075,27.995],[86.079,28.084],[86.137,28.114],[86.174,28.092],[86.218,28.022],[86.329,27.96],[86.409,27.929],[86.485,27.94],[86.517,27.964],[86.554,28.085],[86.614,28.103],[86.691,28.095],[86.72,28.071],[86.75,28.022],[86.842,27.999],[86.934,27.968],[87.02,27.929],[87.141,27.838],[87.291,27.822],[87.464,27.824],[87.555,27.822],[87.623,27.815],[87.683,27.821],[87.861,27.886],[87.933,27.891],[88.023,27.883],[88.11,27.871]];

const RING_BBOX = NEPAL_RING.reduce(
  (b, [x, y]) => ({ minX: Math.min(b.minX, x), maxX: Math.max(b.maxX, x), minY: Math.min(b.minY, y), maxY: Math.max(b.maxY, y) }),
  { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
);

/**
 * Equirectangular projection of Nepal's outline into a width-wide box (x
 * shrunk by cos 28° so the country isn't stretched). For small SVG maps.
 */
export function nepalMap(width: number): { height: number; outline: string; project: (lon: number, lat: number) => [number, number] } {
  const k = Math.cos((28 * Math.PI) / 180);
  const pad = 6;
  const spanX = (RING_BBOX.maxX - RING_BBOX.minX) * k;
  const spanY = RING_BBOX.maxY - RING_BBOX.minY;
  const scale = (width - 2 * pad) / spanX;
  const height = Math.round(spanY * scale + 2 * pad);
  const project = (lon: number, lat: number): [number, number] => [
    pad + (lon - RING_BBOX.minX) * k * scale,
    pad + (RING_BBOX.maxY - lat) * scale,
  ];
  const outline = NEPAL_RING.map(([x, y], i) => {
    const [px, py] = project(x, y);
    return `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
  }).join('') + 'Z';
  return { height, outline, project };
}

/** Even-odd ray cast against the Nepal outline. */
export function pointInNepal(lon: number, lat: number): boolean {
  if (lon < RING_BBOX.minX || lon > RING_BBOX.maxX || lat < RING_BBOX.minY || lat > RING_BBOX.maxY) return false;
  let inside = false;
  for (let i = 0, j = NEPAL_RING.length - 1; i < NEPAL_RING.length; j = i++) {
    const [xi, yi] = NEPAL_RING[i];
    const [xj, yj] = NEPAL_RING[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// ---- Places ------------------------------------------------------------------

export interface Place {
  slug: string;
  name: string;
  lat: number;
  lon: number;
}

/** Cities on the Nepal-wide weather/air board: every region and altitude band. */
const WEATHER_SLUGS: Array<[string, string]> = [
  ['kathmandu', 'Kathmandu'], ['pokhara', 'Pokhara'], ['biratnagar', 'Biratnagar'],
  ['birgunj', 'Birgunj'], ['bharatpur', 'Bharatpur'], ['butwal', 'Butwal'],
  ['dharan', 'Dharan'], ['hetauda', 'Hetauda'], ['janakpur', 'Janakpur'],
  ['nepalgunj', 'Nepalgunj'], ['dhangadhi', 'Dhangadhi'], ['ghorahi', 'Ghorahi'],
  ['surkhet', 'Birendranagar (Surkhet)'], ['mahendranagar', 'Mahendranagar'],
  ['ilam', 'Ilam'], ['jumla', 'Jumla'], ['namche-bazaar', 'Namche Bazaar'],
];

function withCoords(pairs: Array<[string, string]>): Place[] {
  return pairs.flatMap(([slug, name]) => {
    const c = cityCoords(slug);
    return c ? [{ slug, name, ...c }] : [];
  });
}

export const WEATHER_PLACES: Place[] = withCoords(WEATHER_SLUGS);

/** Every Nepal place we have coordinates for — reference points for "near X". */
const REFERENCE_PLACES: Place[] = (() => {
  const seen = new Set<string>();
  const out: Place[] = [];
  for (const p of [...WEATHER_PLACES, ...withCoords(NEPAL_CITIES.map((c) => [c.slug, c.name]))]) {
    if (seen.has(p.slug)) continue;
    seen.add(p.slug);
    out.push(p);
  }
  return out;
})();

export function nearestPlace(lat: number, lon: number): { slug: string; name: string; km: number } | null {
  let best: { slug: string; name: string; km: number } | null = null;
  for (const p of REFERENCE_PLACES) {
    const km = haversineKm(lat, lon, p.lat, p.lon);
    if (!best || km < best.km) best = { slug: p.slug, name: p.name, km: Math.round(km) };
  }
  return best;
}

// ---- Fuel prices (Nepal Oil Corporation) --------------------------------------

export type FuelKey = 'petrol' | 'diesel' | 'kerosene' | 'lpg' | 'atf';

export const FUEL_KEYS: FuelKey[] = ['petrol', 'diesel', 'kerosene', 'lpg', 'atf'];

export const FUEL_LABELS: Record<FuelKey, { en: string; ne: string; unit: string }> = {
  petrol: { en: 'Petrol', ne: 'पेट्रोल', unit: 'litre' },
  diesel: { en: 'Diesel', ne: 'डिजेल', unit: 'litre' },
  kerosene: { en: 'Kerosene', ne: 'मट्टितेल', unit: 'litre' },
  lpg: { en: 'LP gas', ne: 'एलपी ग्यास', unit: '14.2 kg cylinder' },
  atf: { en: 'Jet fuel (ATF, duty paid)', ne: 'हवाई इन्धन', unit: 'litre' },
};

const NOC_SLUGS: Record<string, FuelKey> = {
  petrol: 'petrol',
  diesel: 'diesel',
  kerosene: 'kerosene',
  'lp-gas': 'lpg',
  'aviation-fuel-jet': 'atf',
};

const FUEL_BOUNDS: Record<FuelKey, [number, number]> = {
  petrol: [50, 600], diesel: [50, 600], kerosene: [50, 600], atf: [50, 600], lpg: [500, 6000],
};

export type FuelPrices = Partial<Record<FuelKey, number>>;

export interface FuelData {
  effectiveDate: string | null; // latest Kathmandu revision date (YYYY-MM-DD)
  depots: Array<{ depot: string; prices: FuelPrices }>; // Kathmandu first
  revisions: Array<{ date: string; prices: FuelPrices; changed: FuelKey[] }>; // Kathmandu, newest first
}

interface FuelRecord { date: string; depot: string; fuel: FuelKey; price: number }

/** Upstream spellings → the usual ones. */
const DEPOT_NAMES: Record<string, string> = { Nepalgung: 'Nepalgunj', Amlekhjung: 'Amlekhgunj' };

/** Drop isolated entry errors: a value >25% off both of its neighbours. */
function dropSpikes<T extends { price: number }>(series: T[]): T[] {
  return series.filter((p, i) => {
    const prev = series[i - 1];
    const next = series[i + 1];
    if (!prev || !next) return true;
    const off = (a: number, b: number) => Math.abs(a - b) / b > 0.25;
    return !(off(p.price, prev.price) && off(p.price, next.price));
  });
}

/**
 * NOC /api/fuel-prices payload → current price per depot and Kathmandu's
 * revision history (last 18 months, carry-forward, unchanged re-posts dropped).
 * Returns null when nothing usable is in the payload.
 */
export function parseNocFuel(payload: unknown, todayIso: string): FuelData | null {
  const rows = (payload as { data?: unknown } | null)?.data;
  if (!Array.isArray(rows)) return null;
  const records: FuelRecord[] = [];
  for (const r of rows as Array<Record<string, unknown>>) {
    const slug = (r.fuel_type as { slug?: unknown } | undefined)?.slug;
    const depot = (r.location as { name?: unknown } | undefined)?.name;
    const fuel = typeof slug === 'string' ? NOC_SLUGS[slug] : undefined;
    const price = Number(r.price);
    const date = typeof r.price_date === 'string' ? r.price_date.slice(0, 10) : '';
    if (!fuel || typeof depot !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayIso) continue;
    const [lo, hi] = FUEL_BOUNDS[fuel];
    if (!Number.isFinite(price) || price < lo || price > hi) continue;
    const name = depot.trim();
    records.push({ date, depot: DEPOT_NAMES[name] ?? name, fuel, price });
  }
  if (records.length === 0) return null;

  // Clean each depot×fuel series, then take its latest value.
  const series = new Map<string, FuelRecord[]>();
  for (const r of records) {
    const k = `${r.depot}|${r.fuel}`;
    series.set(k, [...(series.get(k) ?? []), r]);
  }
  const cleaned = new Map<string, FuelRecord[]>();
  for (const [k, s] of series) {
    // Same-day duplicates: keep the last one posted.
    const byDate = new Map<string, FuelRecord>();
    for (const r of s) byDate.set(r.date, r);
    cleaned.set(k, dropSpikes([...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1))));
  }

  // Depots NOC stopped updating (old border supply points) would show prices
  // months out of date: keep only depots revised within 60 days of the newest.
  const newest = records.reduce((m, r) => (r.date > m ? r.date : m), '');
  const cutoff = new Date(Date.parse(`${newest}T00:00:00Z`) - 60 * 86_400_000).toISOString().slice(0, 10);
  const depotMap = new Map<string, FuelPrices>();
  for (const s of cleaned.values()) {
    const last = s[s.length - 1];
    if (!last || last.date < cutoff) continue;
    depotMap.set(last.depot, { ...(depotMap.get(last.depot) ?? {}), [last.fuel]: last.price });
  }
  const depots = [...depotMap.entries()]
    .map(([depot, prices]) => ({ depot, prices }))
    .sort((a, b) => (a.depot === 'Kathmandu' ? -1 : b.depot === 'Kathmandu' ? 1 : a.depot.localeCompare(b.depot)));

  // Kathmandu revisions with carry-forward state.
  const since = new Date(`${todayIso}T00:00:00Z`);
  since.setUTCMonth(since.getUTCMonth() - 18);
  const sinceIso = since.toISOString().slice(0, 10);
  const ktm = FUEL_KEYS.flatMap((f) => cleaned.get(`Kathmandu|${f}`) ?? []).filter((r) => r.date >= sinceIso);
  const dates = [...new Set(ktm.map((r) => r.date))].sort();
  const state: FuelPrices = {};
  const revisions: FuelData['revisions'] = [];
  dates.forEach((date, i) => {
    const changed: FuelKey[] = [];
    for (const r of ktm.filter((x) => x.date === date)) {
      // A fuel's first appearance in the window isn't a price change.
      if (state[r.fuel] !== undefined && state[r.fuel] !== r.price) changed.push(r.fuel);
      state[r.fuel] = r.price;
    }
    if (i === 0 || changed.length > 0) revisions.push({ date, prices: { ...state }, changed });
  });
  revisions.reverse();

  const ktmDates = ktm.map((r) => r.date).sort();
  return { effectiveDate: ktmDates[ktmDates.length - 1] ?? null, depots, revisions };
}

export async function fetchNocFuel(todayIso: string): Promise<FuelData | null> {
  try {
    const res = await fetch('https://noc.org.np/api/fuel-prices?per_page=1000', { ...withTimeout(10000), headers: UA });
    if (!res.ok) throw new Error(`noc ${res.status}`);
    return parseNocFuel(await res.json(), todayIso);
  } catch (err) {
    console.error('[open-data] noc fuel failed', err instanceof Error ? err.message : err);
    return null;
  }
}

// ---- Weather + air across Nepal (Open-Meteo) ---------------------------------

export interface ForecastDay {
  day: string; // YYYY-MM-DD (Nepal)
  code: number;
  maxC: number;
  minC: number;
  rainPct: number | null;
}

export interface PlaceWeather {
  slug: string;
  name: string;
  tempC: number | null;
  weatherCode: number | null;
  aqi: number | null;
  pm25: number | null;
  forecast: ForecastDay[];
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * Multi-location Open-Meteo responses (arrays, same order as `places`) →
 * one row per place. Air may be missing (null fields); the weather payload
 * must line up with `places` or the whole parse is rejected.
 */
export function parseNepalWeather(places: Place[], wx: unknown, aq: unknown): PlaceWeather[] {
  if (!Array.isArray(wx) || wx.length !== places.length) return [];
  const air = Array.isArray(aq) && aq.length === places.length ? aq : null;
  return places.map((p, i) => {
    const w = wx[i] as { current?: Record<string, unknown>; daily?: Record<string, unknown[]> };
    const a = (air?.[i] as { current?: Record<string, unknown> } | undefined)?.current;
    const d = w?.daily ?? {};
    const days = Array.isArray(d.time) ? d.time : [];
    const forecast: ForecastDay[] = [];
    days.forEach((day, j) => {
      const maxC = num(d.temperature_2m_max?.[j]);
      const minC = num(d.temperature_2m_min?.[j]);
      const code = num(d.weather_code?.[j]);
      if (typeof day !== 'string' || maxC == null || minC == null || code == null) return;
      forecast.push({ day, code, maxC: Math.round(maxC), minC: Math.round(minC), rainPct: num(d.precipitation_probability_max?.[j]) });
    });
    const t = num(w?.current?.temperature_2m);
    const aqi = num(a?.us_aqi);
    const pm = num(a?.pm2_5);
    return {
      slug: p.slug,
      name: p.name,
      tempC: t == null ? null : Math.round(t * 10) / 10,
      weatherCode: num(w?.current?.weather_code),
      aqi: aqi == null ? null : Math.round(aqi),
      pm25: pm == null ? null : Math.round(pm * 10) / 10,
      forecast,
    };
  });
}

export async function fetchNepalWeather(places: Place[] = WEATHER_PLACES): Promise<PlaceWeather[]> {
  const lat = places.map((p) => p.lat).join(',');
  const lon = places.map((p) => p.lon).join(',');
  try {
    const [wxRes, aqRes] = await Promise.all([
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=7&timezone=Asia%2FKathmandu`, withTimeout()),
      fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5&timezone=Asia%2FKathmandu`, withTimeout()).catch(() => null),
    ]);
    if (!wxRes.ok) throw new Error(`open-meteo forecast ${wxRes.status}`);
    const wx = await wxRes.json();
    const aq = aqRes && aqRes.ok ? await aqRes.json() : null;
    return parseNepalWeather(places, wx, aq);
  } catch (err) {
    console.error('[open-data] nepal weather failed', err instanceof Error ? err.message : err);
    return [];
  }
}

// ---- World Bank indicators --------------------------------------------------

export type IndicatorUnit = 'usd-bn' | 'usd' | 'pct' | 'people-m' | 'years';

export const WB_INDICATORS: Array<{ id: string; label: string; unit: IndicatorUnit; note?: string }> = [
  { id: 'NY.GDP.MKTP.CD', label: 'GDP', unit: 'usd-bn', note: 'Current US dollars' },
  { id: 'NY.GDP.PCAP.CD', label: 'GDP per person', unit: 'usd', note: 'Current US dollars' },
  { id: 'NY.GDP.MKTP.KD.ZG', label: 'GDP growth', unit: 'pct', note: 'Annual, constant prices' },
  { id: 'FP.CPI.TOTL.ZG', label: 'Inflation', unit: 'pct', note: 'Consumer prices, annual' },
  { id: 'BX.TRF.PWKR.CD.DT', label: 'Remittances received', unit: 'usd-bn', note: 'Personal remittances, current US dollars' },
  { id: 'BX.TRF.PWKR.DT.GD.ZS', label: 'Remittances as share of GDP', unit: 'pct' },
  { id: 'SP.POP.TOTL', label: 'Population', unit: 'people-m' },
  { id: 'SP.URB.TOTL.IN.ZS', label: 'Urban population', unit: 'pct', note: 'Share of total population' },
  { id: 'SP.DYN.LE00.IN', label: 'Life expectancy at birth', unit: 'years' },
  { id: 'EG.ELC.ACCS.ZS', label: 'Access to electricity', unit: 'pct', note: 'Share of population' },
  { id: 'IT.NET.USER.ZS', label: 'Internet users', unit: 'pct', note: 'Share of population' },
  { id: 'SL.UEM.TOTL.ZS', label: 'Unemployment', unit: 'pct', note: 'ILO modelled estimate, share of labour force' },
];

export interface Indicator {
  id: string;
  label: string;
  unit: IndicatorUnit;
  note?: string;
  series: Array<{ year: number; value: number }>; // ascending, non-null only
}

export function parseWorldBank(payload: unknown): Indicator[] {
  if (!Array.isArray(payload) || !Array.isArray(payload[1])) return [];
  const byId = new Map<string, Array<{ year: number; value: number }>>();
  for (const r of payload[1] as Array<Record<string, unknown>>) {
    const id = (r.indicator as { id?: unknown } | undefined)?.id;
    const year = Number(r.date);
    const value = num(r.value);
    if (typeof id !== 'string' || !Number.isInteger(year) || value == null) continue;
    byId.set(id, [...(byId.get(id) ?? []), { year, value }]);
  }
  return WB_INDICATORS.flatMap((def) => {
    const s = byId.get(def.id);
    if (!s || s.length === 0) return [];
    return [{ ...def, series: [...s].sort((a, b) => a.year - b.year) }];
  });
}

export async function fetchWorldBank(): Promise<Indicator[]> {
  const ids = WB_INDICATORS.map((i) => i.id).join(';');
  try {
    const res = await fetch(
      `https://api.worldbank.org/v2/country/NPL/indicator/${ids}?source=2&format=json&date=2000:2030&per_page=1000`,
      { ...withTimeout(20000), headers: UA },
    );
    if (!res.ok) throw new Error(`worldbank ${res.status}`);
    return parseWorldBank(await res.json());
  } catch (err) {
    console.error('[open-data] world bank failed', err instanceof Error ? err.message : err);
    return [];
  }
}

export function formatIndicator(unit: IndicatorUnit, v: number): string {
  switch (unit) {
    case 'usd-bn': return `US$${(v / 1e9).toFixed(1)} bn`;
    case 'usd': return `US$${Math.round(v).toLocaleString('en-US')}`;
    case 'pct': return `${v.toFixed(1)}%`;
    case 'people-m': return `${(v / 1e6).toFixed(2)} million`;
    case 'years': return `${v.toFixed(1)} years`;
  }
}

// ---- Fire hotspots (NASA FIRMS, NOAA-20 VIIRS) --------------------------------

export interface Hotspot {
  lat: number;
  lon: number;
  timeMs: number;
  frp: number;          // fire radiative power, MW
  confidence: string;   // VIIRS: low | nominal | high
  night: boolean;
  near: { slug: string; name: string; km: number } | null;
}

/**
 * FIRMS VIIRS CSV → hotspots inside Nepal's border, newest first. The regional
 * file covers all of South Asia; the bbox check rejects most lines before the
 * polygon test, which is the expensive part.
 */
export function parseFirmsCsv(text: string): Hotspot[] {
  const lines = text.split('\n');
  const header = (lines[0] ?? '').trim().split(',');
  const col = (name: string) => header.indexOf(name);
  const iLat = col('latitude'), iLon = col('longitude'), iDate = col('acq_date'), iTime = col('acq_time');
  const iFrp = col('frp'), iConf = col('confidence'), iDn = col('daynight');
  if ([iLat, iLon, iDate, iTime].some((i) => i < 0)) return [];
  const out: Hotspot[] = [];
  for (let n = 1; n < lines.length; n++) {
    const f = lines[n].split(',');
    const lat = Number(f[iLat]);
    const lon = Number(f[iLon]);
    if (!(lat >= RING_BBOX.minY && lat <= RING_BBOX.maxY && lon >= RING_BBOX.minX && lon <= RING_BBOX.maxX)) continue;
    if (!pointInNepal(lon, lat)) continue;
    const date = f[iDate] ?? '';
    const hhmm = (f[iTime] ?? '').trim().padStart(4, '0');
    const timeMs = Date.parse(`${date}T${hhmm.slice(0, 2)}:${hhmm.slice(2)}:00Z`);
    if (!Number.isFinite(timeMs)) continue;
    out.push({
      lat,
      lon,
      timeMs,
      frp: iFrp >= 0 ? Number(f[iFrp]) || 0 : 0,
      confidence: iConf >= 0 ? (f[iConf] ?? '').trim() : '',
      night: iDn >= 0 ? (f[iDn] ?? '').trim() === 'N' : false,
      near: nearestPlace(lat, lon),
    });
  }
  return out.sort((a, b) => b.timeMs - a.timeMs);
}

const FIRMS_7D = 'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_South_Asia_7d.csv';

/** Last 7 days of Nepal hotspots; null on failure (an empty list is a real answer). */
export async function fetchNepalFires(): Promise<Hotspot[] | null> {
  try {
    const res = await fetch(FIRMS_7D, { ...withTimeout(20000), headers: UA });
    if (!res.ok) throw new Error(`firms ${res.status}`);
    const text = await res.text();
    if (!text.startsWith('latitude')) throw new Error('firms: unexpected body');
    return parseFirmsCsv(text);
  } catch (err) {
    console.error('[open-data] firms failed', err instanceof Error ? err.message : err);
    return null;
  }
}
