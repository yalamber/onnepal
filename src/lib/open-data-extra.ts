/**
 * More open datasets: NOC fuel prices, Nepal-wide weather + air (Open-Meteo),
 * World Bank indicators, and NASA FIRMS fire hotspots. Same contract as
 * open-data.ts: pure parsers (unit-tested) + fetchers that never throw and
 * return null/[] on failure, so a dead upstream keeps the last good snapshot.
 */

import { NEPAL_CITIES, cityCoords } from '@/lib/nepal-cities';
import { NEPAL_OUTLINE } from '@/lib/map/nepal-outline';

const UA = { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com/about)' };

function withTimeout(ms = 8000): { signal: AbortSignal } {
  return { signal: AbortSignal.timeout(ms) };
}

// ---- Nepal border ------------------------------------------------------------

/**
 * Nepal's outline, [lon, lat]: the official 2020 map (includes Kalapani,
 * Lipulekh and Limpiyadhura), generated from Open Knowledge Nepal's boundary
 * data. See src/lib/map/nepal-outline.ts.
 */
const NEPAL_RING = NEPAL_OUTLINE;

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

/** City pages named after a district are measured from, and called by, their town. */
const TOWN_NAMES: Record<string, string> = {
  palpa: 'Tansen', kapilvastu: 'Taulihawa', bardiya: 'Gulariya', solukhumbu: 'Salleri', mustang: 'Lo Manthang',
};

/** Every Nepal place we have coordinates for — reference points for "near X". */
const REFERENCE_PLACES: Place[] = (() => {
  const seen = new Set<string>();
  const out: Place[] = [];
  for (const p of [...WEATHER_PLACES, ...withCoords(NEPAL_CITIES.map((c) => [c.slug, c.name]))]) {
    if (seen.has(p.slug)) continue;
    seen.add(p.slug);
    if (p.slug === 'thamel' || p.slug === 'dang' || p.slug === 'patan') continue; // a neighbourhood, or the same spot as another entry (Ghorahi, Lalitpur)
    out.push(TOWN_NAMES[p.slug] ? { ...p, name: TOWN_NAMES[p.slug] } : p);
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
  /** Total rain (and melted snow) for the day, mm; absent in snapshots from before it was fetched. */
  rainMm?: number;
  /** New snow for the day, cm. */
  snowCm?: number;
}

export interface PlaceWeather {
  slug: string;
  name: string;
  lat: number;
  lon: number;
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
  // For a single location Open-Meteo answers with one object, not a list.
  const single = places.length === 1;
  if (single && wx && typeof wx === 'object' && !Array.isArray(wx)) wx = [wx];
  if (single && aq && typeof aq === 'object' && !Array.isArray(aq)) aq = [aq];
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
      const rainMm = num(d.precipitation_sum?.[j]);
      const snowCm = num(d.snowfall_sum?.[j]);
      forecast.push({
        day, code, maxC: Math.round(maxC), minC: Math.round(minC), rainPct: num(d.precipitation_probability_max?.[j]),
        ...(rainMm != null ? { rainMm: Math.round(rainMm) } : {}), ...(snowCm != null ? { snowCm: Math.round(snowCm) } : {}),
      });
    });
    const t = num(w?.current?.temperature_2m);
    const aqi = num(a?.us_aqi);
    const pm = num(a?.pm2_5);
    return {
      slug: p.slug,
      name: p.name,
      lat: p.lat,
      lon: p.lon,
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
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum&forecast_days=7&timezone=Asia%2FKathmandu`, withTimeout()),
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

export type IndicatorUnit = 'usd-bn' | 'usd' | 'pct' | 'people-m' | 'years' | 'per-1000' | 'per-100k' | 'births' | 'people' | 'tonnes';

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
  /** The heading it is shown under, for sets that have them. */
  group?: string;
  /** Which way is good news, where that is not in dispute (fewer deaths, more literacy). Unset: neither, and the page uses no green or red. */
  better?: 'lower' | 'higher';
  series: Array<{ year: number; value: number }>; // ascending, non-null only
}

export type IndicatorDef = Omit<Indicator, 'series'>;

/**
 * Health, schooling, work and land: a second set from the same World
 * Development Indicators (CC BY 4.0), for /data/society. Each was checked
 * to have a run of years for Nepal; series that are mostly gaps (poverty at
 * the national line has one year) are left out, and so is one that stops at
 * a freak year (tourist arrivals end in 2020, at the pandemic's low, which
 * the page would show as the latest figure). Labels are plain, and the
 * note says what the World Bank's own definition adds.
 */
export const SOCIETY_GROUPS = ['Health', 'Schooling', 'Home', 'Work and movement', 'Land and energy'] as const;
export const WB_SOCIETY: IndicatorDef[] = [
  { id: 'SH.DYN.MORT', group: 'Health', label: 'Deaths before age five', unit: 'per-1000', note: 'Per 1,000 live births', better: 'lower' },
  { id: 'SH.STA.MMRT', group: 'Health', label: 'Women dying in pregnancy or childbirth', unit: 'per-100k', note: 'Per 100,000 live births; while pregnant or within 42 days after; a modelled estimate', better: 'lower' },
  { id: 'SP.DYN.TFRT.IN', group: 'Health', label: 'Births per woman', unit: 'births' },
  { id: 'SH.XPD.CHEX.GD.ZS', group: 'Health', label: 'Health spending', unit: 'pct', note: 'Share of GDP; current spending from all sources, not buildings or equipment' },
  { id: 'SE.ADT.LITR.ZS', group: 'Schooling', label: 'Adults who can read and write', unit: 'pct', note: 'Ages 15 and above; measured in census and survey years only', better: 'higher' },
  { id: 'SE.SEC.ENRR', group: 'Schooling', label: 'Secondary school enrolment', unit: 'pct', note: 'Gross: all pupils enrolled, of any age, against the population of secondary-school age, so it can pass 100%' },
  { id: 'SE.XPD.TOTL.GD.ZS', group: 'Schooling', label: 'Government spending on education', unit: 'pct', note: 'Share of GDP' },
  { id: 'SH.H2O.BASW.ZS', group: 'Home', label: 'People with basic drinking water', unit: 'pct', note: 'An improved source within a 30-minute round trip', better: 'higher' },
  { id: 'SH.STA.BASS.ZS', group: 'Home', label: 'People with basic sanitation', unit: 'pct', note: 'An improved toilet not shared with other households', better: 'higher' },
  { id: 'SL.TLF.CACT.FE.ZS', group: 'Work and movement', label: 'Women in the labour force', unit: 'pct', note: 'Share of women aged 15 and above, working or looking for work; a modelled ILO estimate' },
  { id: 'SM.POP.NETM', group: 'Work and movement', label: 'Net migration', unit: 'people', note: 'People arriving less people leaving, each year; UN estimates, and projections for the latest years' },
  { id: 'NV.AGR.TOTL.ZS', group: 'Land and energy', label: 'Farming, forestry and fishing', unit: 'pct', note: 'Share of GDP' },
  { id: 'AG.LND.FRST.ZS', group: 'Land and energy', label: 'Forest', unit: 'pct', note: 'Share of land area' },
  { id: 'EG.FEC.RNEW.ZS', group: 'Land and energy', label: 'Energy from renewable sources', unit: 'pct', note: 'Share of all energy used; counts firewood and other biomass as well as hydropower' },
  { id: 'EN.GHG.CO2.PC.CE.AR5', group: 'Land and energy', label: 'Carbon dioxide per person', unit: 'tonnes', note: 'Tonnes a year, leaving out land use and forestry' },
];

/**
 * Stored series under today's labels and notes: what is stored keeps the
 * wording of the day it was fetched, and a correction to a label must not
 * wait a week for the next fetch. A series no longer listed is dropped.
 */
export function withCurrentDefs(stored: Indicator[], defs: IndicatorDef[]): Indicator[] {
  const byId = new Map(stored.map((i) => [i.id, i]));
  return defs.flatMap((def) => {
    const s = byId.get(def.id);
    return s && Array.isArray(s.series) && s.series.length > 0 ? [{ ...def, series: s.series }] : [];
  });
}

export function parseWorldBank(payload: unknown, defs: IndicatorDef[] = WB_INDICATORS): Indicator[] {
  if (!Array.isArray(payload) || !Array.isArray(payload[1])) return [];
  const byId = new Map<string, Array<{ year: number; value: number }>>();
  for (const r of payload[1] as Array<Record<string, unknown>>) {
    const id = (r.indicator as { id?: unknown } | undefined)?.id;
    const year = Number(r.date);
    const value = num(r.value);
    if (typeof id !== 'string' || !Number.isInteger(year) || value == null) continue;
    byId.set(id, [...(byId.get(id) ?? []), { year, value }]);
  }
  return defs.flatMap((def) => {
    const s = byId.get(def.id);
    if (!s || s.length === 0) return [];
    return [{ ...def, series: [...s].sort((a, b) => a.year - b.year) }];
  });
}

export async function fetchWorldBank(defs: IndicatorDef[] = WB_INDICATORS): Promise<Indicator[]> {
  const ids = defs.map((i) => i.id).join(';');
  try {
    const res = await fetch(
      `https://api.worldbank.org/v2/country/NPL/indicator/${ids}?source=2&format=json&date=2000:2030&per_page=1000`,
      { ...withTimeout(20000), headers: UA },
    );
    if (!res.ok) throw new Error(`worldbank ${res.status}`);
    const payload = await res.json();
    // One retired series code fails the whole request, with status 200 and a message in place of rows.
    const refused = (Array.isArray(payload) ? (payload[0] as { message?: unknown } | undefined)?.message : null) ?? null;
    if (refused) console.error('[open-data] world bank refused the request', JSON.stringify(refused).slice(0, 300));
    return parseWorldBank(payload, defs);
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
    case 'people-m': return `${(v / 1e6).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} million`;
    case 'years': return `${v.toFixed(1)} years`;
    case 'per-1000': return `${v.toFixed(1)} per 1,000`;
    case 'per-100k': return `${Math.round(v).toLocaleString('en-US')} per 100,000`;
    case 'births': return `${v.toFixed(2)} births`;
    // A count that can be negative (net migration): a true minus sign, not a hyphen.
    case 'people': return `${v < 0 ? '−' : ''}${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
    case 'tonnes': return `${v.toFixed(2)} tonnes`;
  }
}

/** How each unit is charted: scale, prefix, title suffix, decimals. */
export const INDICATOR_CHART: Record<IndicatorUnit, { scale: number; prefix: string; suffix: string; decimals: number }> = {
  'usd-bn': { scale: 1e-9, prefix: 'US$', suffix: 'billions', decimals: 1 },
  usd: { scale: 1, prefix: 'US$', suffix: '', decimals: 0 },
  pct: { scale: 1, prefix: '', suffix: '%', decimals: 1 },
  'people-m': { scale: 1e-6, prefix: '', suffix: 'millions', decimals: 2 },
  years: { scale: 1, prefix: '', suffix: 'years', decimals: 1 },
  'per-1000': { scale: 1, prefix: '', suffix: 'per 1,000 live births', decimals: 1 },
  'per-100k': { scale: 1, prefix: '', suffix: 'per 100,000 live births', decimals: 0 },
  births: { scale: 1, prefix: '', suffix: 'per woman', decimals: 2 },
  people: { scale: 1e-3, prefix: '', suffix: 'thousands', decimals: 0 },
  tonnes: { scale: 1, prefix: '', suffix: 'tonnes', decimals: 2 },
};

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
