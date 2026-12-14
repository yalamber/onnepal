/**
 * Open-data fetchers: Kalimati wholesale vegetable prices and USGS
 * earthquakes. Same contract as nepal-data.ts — every fetcher is isolated,
 * returns []/null on any failure, 8s timeout, and never throws. Parsers are
 * pure and exported for tests.
 *
 * Licensing: factual data only. USGS is public domain; Kalimati Market
 * Development Board publishes daily factual prices which we re-present with
 * attribution and a link to the source of record.
 */

const FETCH_TIMEOUT_MS = 8000;

function withTimeout(): { signal: AbortSignal } {
  return { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) };
}

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; OnNepalBot/1.0; +https://onnepal.com)' };

// ---- Shared source registry (used by dataset pages and /api/data) ---------

import { bigQuakesUrl, parseBigQuakes, type BigQuake } from './big-quakes';

export interface DatasetSource {
  name: string;
  url: string;
  license: string;
  /** The licence's own address, where the licence asks that it travel with every copy. */
  licenseUrl?: string;
}

export const DATASET_SOURCES: Record<string, DatasetSource> = {
  forex: { name: 'Nepal Rastra Bank', url: 'https://www.nrb.org.np', license: 'Official reference rates, attributed' },
  gold: { name: 'FENEGOSIDA', url: 'https://www.fenegosida.org', license: 'Published trade-body prices, attributed' },
  vegetables: { name: 'Kalimati Fruits & Vegetable Market Development Board', url: 'https://kalimatimarket.gov.np', license: 'Government-published factual prices, attributed' },
  earthquakes: { name: 'USGS Earthquake Hazards Program', url: 'https://earthquake.usgs.gov', license: 'Public domain (US government work); the list since 1900 ("largest" in the JSON) includes ISC-GEM events and is CC BY-SA 3.0' },
  air: { name: 'Open-Meteo', url: 'https://open-meteo.com', license: 'CC BY 4.0, attributed', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' },
  fuel: { name: 'Nepal Oil Corporation', url: 'https://noc.org.np/retailprice', license: 'Government-published factual prices, attributed' },
  weather: { name: 'Open-Meteo', url: 'https://open-meteo.com', license: 'CC BY 4.0, attributed', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' },
  economy: { name: 'World Bank, World Development Indicators', url: 'https://data.worldbank.org/country/nepal', license: 'CC BY 4.0, attributed', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' },
  society: { name: 'World Bank, World Development Indicators', url: 'https://data.worldbank.org/country/nepal', license: 'CC BY 4.0, attributed', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' },
  fires: { name: 'NASA FIRMS (NOAA-20 VIIRS)', url: 'https://firms.modaps.eosdis.nasa.gov', license: 'NASA open data, attributed (LANCE FIRMS / ESDIS)' },
  rivers: { name: 'Open-Meteo Flood API, from the Copernicus Emergency Management Service (GloFAS v4)', url: 'https://open-meteo.com/en/docs/flood-api', license: 'API data CC BY 4.0, attributed; contains modified Copernicus Emergency Management Service information', licenseUrl: 'https://open-meteo.com/en/licence' },
  neighbours: { name: 'World Bank, World Development Indicators', url: 'https://data.worldbank.org', license: 'CC BY 4.0, attributed', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' },
  hospitals: { name: 'OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright', license: 'ODbL 1.0, attributed; this list is offered under the same licence', licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/' },
  tourism: { name: 'Ministry of Culture, Tourism and Civil Aviation, Nepal Tourism Statistics (from the Department of Immigration and Nepal Rastra Bank); recent months from the Nepal Tourism Board', url: 'https://www.tourism.gov.np/content/711/nepal-tourism-statistics-2025/', license: 'Government-published figures, attributed (no licence is stated)' },
  schools: { name: 'Center for Education and Human Resource Development, Flash I reports (Ministry of Education, Science and Technology)', url: 'https://cehrd.gov.np', license: 'Government-published figures, attributed (no licence is stated)' },
  population: { name: 'UNFPA, Common Operational Dataset on Population Statistics (Humanitarian Data Exchange)', url: 'https://data.humdata.org/dataset/cod-ps-npl', license: 'CC BY 3.0 IGO, attributed', licenseUrl: 'https://creativecommons.org/licenses/by/3.0/igo/' },
};

// ---- Devanagari numerals ---------------------------------------------------

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

/**
 * Parse a number that may use Devanagari digits, thousand separators, and a
 * rupee prefix ("रू ६५.००" → 65). Null when nothing numeric remains.
 */
export function devanagariToNumber(s: string): number | null {
  const ascii = s.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d);
  // Exactly one numeric group, or the cell isn't a single price — a range
  // like "60-70" must be rejected, never concatenated into 6070.
  const groups = ascii.match(/\d[\d,]*(?:\.\d+)?/g);
  if (!groups || groups.length !== 1) return null;
  const cleaned = groups[0].replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

// ---- Kalimati vegetable prices ---------------------------------------------

export interface VegPrice {
  name: string;          // Nepali commodity name as published
  nameEn: string | null; // English name for mapped staples
  unit: string;          // as published (केजी, के.जी., दर्जन…)
  min: number;
  max: number;
  avg: number;
}

/**
 * Staples: the market's exact published name → a unique English label.
 * Exact matching on purpose. Substring matching mislabelled lookalikes
 * (ब्रोकाउली contains काउली), and it merged varieties under one label,
 * which collided their history keys. An unrecognised or renamed variety
 * just drops to the full Nepali list. Labels must stay unique: each one
 * is a history key (see historyKeyForStaple).
 */
export const VEG_STAPLES: Record<string, string> = {
  'गोलभेडा ठूलो(भारतीय)': 'Tomato, big (Indian)',
  'गोलभेडा सानो(लोकल)': 'Tomato, small (local)',
  'गोलभेडा सानो(तराई)': 'Tomato, small (Terai)',
  'आलु रातो(लाम्चो)': 'Potato, red (long)',
  'आलु रातो(भारतीय)': 'Potato, red (Indian)',
  'आलु सेतो': 'Potato, white',
  'प्याज सुकेको(भारतीय)': 'Onion, dry (Indian)',
  'गाजर(लोकल)': 'Carrot (local)',
  'गाजर(तराई)': 'Carrot (Terai)',
  'बन्दा(लोकल)': 'Cabbage (local)',
  'रातो बन्दा': 'Red cabbage',
  'काउली स्थानिय': 'Cauliflower (local)',
  'स्थानीय काउली(ज्यापु)': 'Cauliflower (Jyapu)',
  'काउली तराई': 'Cauliflower (Terai)',
  'ब्रोकाउली': 'Broccoli',
  'मूला रातो': 'Radish, red',
  'सेतो मूला(हाइब्रीड)': 'Radish, white (hybrid)',
  'गान्टे मूला': 'Kohlrabi',
  'भन्टा लाम्चो': 'Eggplant (long)',
  'भन्टा डल्लो': 'Eggplant (round)',
  'बोडी(तने)': 'Yardlong beans',
  'कागती': 'Lemon',
  'अदुवा': 'Ginger',
  'खुर्सानी हरियो(लाम्चो)': 'Green chili (long)',
  'खुर्सानी हरियो(बुलेट)': 'Green chili (bullet)',
  'खुर्सानी हरियो(माछे)': 'Green chili (Machhe)',
  'खुर्सानी हरियो(अकबरे)': 'Akabare chili',
  'लसुन सुकेको चाइनिज': 'Garlic, dry (Chinese)',
  'लसुन सुकेको नेपाली': 'Garlic, dry (Nepali)',
};

/** The staples featured on the homepage and given trends. */
export const HEADLINE_STAPLES = {
  tomato: 'Tomato, big (Indian)',
  potato: 'Potato, red (long)',
  onion: 'Onion, dry (Indian)',
} as const;

// Published spacing varies ("प्याज सुकेको (भारतीय)"), so compare whitespace-free.
const squash = (s: string) => s.replace(/\s+/g, '');
const STAPLES_BY_KEY = new Map(Object.entries(VEG_STAPLES).map(([np, en]) => [squash(np), en]));

export function stapleEnglishName(nepaliName: string): string | null {
  return STAPLES_BY_KEY.get(squash(nepaliName)) ?? null;
}

/**
 * Parse the Kalimati daily price table (#commodityPriceParticular: name,
 * unit, min, max, avg). Pure regex parsing like the gold scraper — no DOM.
 * Rows that don't yield three finite prices are skipped; an unrecognized
 * layout yields [] so the snapshot keeps its last good value.
 */
export function parseKalimatiHtml(html: string): VegPrice[] {
  const tableMatch = html.match(/<table[^>]*id="commodityPriceParticular"[\s\S]*?<\/table>/);
  if (!tableMatch) return [];
  const rows = [...tableMatch[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)];
  const out: VegPrice[] = [];
  for (const row of rows) {
    const cells = [...row[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)]
      .map((c) => c[1].replace(/<[^>]+>/g, '').trim());
    if (cells.length < 5) continue;
    const [name, unit, minS, maxS, avgS] = cells;
    const min = devanagariToNumber(minS);
    const max = devanagariToNumber(maxS);
    const avg = devanagariToNumber(avgS);
    if (!name || min === null || max === null || avg === null) continue;
    out.push({ name, nameEn: stapleEnglishName(name), unit, min, max, avg });
  }
  return out;
}

export async function fetchKalimatiPrices(): Promise<VegPrice[]> {
  try {
    const res = await fetch('https://kalimatimarket.gov.np/price', { ...withTimeout(), headers: UA });
    if (!res.ok) throw new Error(`kalimati ${res.status}`);
    return parseKalimatiHtml(await res.text());
  } catch (err) {
    console.error('[open-data] kalimati failed', err instanceof Error ? err.message : err);
    return [];
  }
}

// ---- Earthquakes (USGS) ------------------------------------------------------

export interface Quake {
  mag: number;
  place: string;
  timeMs: number;
  depthKm: number;
  url: string;
  id: string;
  lat: number;
  lon: number;
}

/** Map a USGS FDSN GeoJSON payload to Quakes; features missing mag are skipped. */
export function mapUsgsFeatures(geojson: unknown): Quake[] {
  const features = (geojson as { features?: Array<{
    id?: string;
    properties?: { mag?: number | null; place?: string | null; time?: number; url?: string };
    geometry?: { coordinates?: number[] };
  }> })?.features;
  if (!Array.isArray(features)) return [];
  const out: Quake[] = [];
  for (const f of features) {
    const mag = f.properties?.mag;
    const time = f.properties?.time;
    if (typeof mag !== 'number' || typeof time !== 'number') continue;
    out.push({
      mag,
      place: f.properties?.place ?? 'Nepal region',
      timeMs: time,
      depthKm: f.geometry?.coordinates?.[2] ?? 0,
      url: f.properties?.url ?? 'https://earthquake.usgs.gov',
      id: f.id ?? `${time}-${mag}`,
      // GeoJSON order is [lon, lat, depth].
      lon: f.geometry?.coordinates?.[0] ?? 0,
      lat: f.geometry?.coordinates?.[1] ?? 0,
    });
  }
  return out;
}

/**
 * Quakes within `km` of a point, nearest-in-time order preserved. Entries
 * from pre-coordinate snapshots (no finite lat/lon) are skipped.
 */
export function quakesNear(quakes: Quake[], lat: number, lon: number, km: number): Quake[] {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  return quakes.filter((q) => {
    if (!Number.isFinite(q.lat) || !Number.isFinite(q.lon) || (q.lat === 0 && q.lon === 0)) return false;
    const dLat = rad(q.lat - lat);
    const dLon = rad(q.lon - lon);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat)) * Math.cos(rad(q.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a)) <= km;
  });
}

// ---- Per-city live conditions (Open-Meteo, CC BY 4.0) -----------------------

export interface CityConditions {
  tempC: number;
  weatherCode: number;
  aqi: number | null; // US AQI; null when the air-quality model lacks coverage
}

/** Current temperature/weather + US AQI for a coordinate. Null on failure. */
export async function fetchCityConditions(lat: number, lon: number): Promise<CityConditions | null> {
  try {
    const [wxRes, aqiRes] = await Promise.all([
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code`, withTimeout()),
      fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi`, withTimeout()),
    ]);
    if (!wxRes.ok) throw new Error(`open-meteo ${wxRes.status}`);
    const wx = (await wxRes.json()) as { current?: { temperature_2m?: number; weather_code?: number } };
    if (wx.current?.temperature_2m == null) return null;
    let aqi: number | null = null;
    if (aqiRes.ok) {
      const aq = (await aqiRes.json()) as { current?: { us_aqi?: number | null } };
      aqi = aq.current?.us_aqi != null ? Math.round(aq.current.us_aqi) : null;
    }
    return {
      tempC: Math.round(wx.current.temperature_2m * 10) / 10,
      weatherCode: wx.current.weather_code ?? 0,
      aqi,
    };
  } catch (err) {
    console.error('[open-data] city conditions failed', err instanceof Error ? err.message : err);
    return null;
  }
}

// ---- Air history (Open-Meteo hourly, averaged per Kathmandu day) ----------

export interface AirHistoryPoint {
  day: string;  // YYYY-MM-DD, Kathmandu civil day
  aqi: number;  // daily mean US AQI, rounded
  pm25: number; // daily mean PM2.5 µg/m³, 1 decimal
}

const MIN_HOURS_PER_DAY = 18;

/**
 * Hourly Open-Meteo air-quality payload (timezone=Asia/Kathmandu, so times
 * are local "YYYY-MM-DDTHH:MM") → one mean point per complete past day.
 * Today and later are dropped: those hours are partly forecast.
 */
export function parseAirHistory(payload: unknown, todayIso: string): AirHistoryPoint[] {
  const h = (payload as { hourly?: { time?: unknown; us_aqi?: unknown; pm2_5?: unknown } } | null)?.hourly;
  if (!h || !Array.isArray(h.time) || !Array.isArray(h.us_aqi) || !Array.isArray(h.pm2_5)) return [];
  const time = h.time as unknown[];
  const aqi = h.us_aqi as unknown[];
  const pm = h.pm2_5 as unknown[];
  const days = new Map<string, { aqi: number[]; pm: number[] }>();
  for (let i = 0; i < time.length; i++) {
    const t = time[i];
    if (typeof t !== 'string' || t.length < 10) continue;
    const day = t.slice(0, 10);
    if (day >= todayIso) continue;
    const bucket = days.get(day) ?? { aqi: [], pm: [] };
    if (typeof aqi[i] === 'number') bucket.aqi.push(aqi[i] as number);
    if (typeof pm[i] === 'number') bucket.pm.push(pm[i] as number);
    days.set(day, bucket);
  }
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return [...days.entries()]
    .filter(([, b]) => b.aqi.length >= MIN_HOURS_PER_DAY && b.pm.length >= MIN_HOURS_PER_DAY)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, b]) => ({ day, aqi: Math.round(mean(b.aqi)), pm25: Math.round(mean(b.pm) * 10) / 10 }));
}

/** ~3 months of daily-average Kathmandu air; [] on any failure. */
export async function fetchAirHistory(todayIso: string, lat = 27.7172, lon = 85.324): Promise<AirHistoryPoint[]> {
  try {
    const res = await fetch(
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&hourly=us_aqi,pm2_5&past_days=92&forecast_days=1&timezone=Asia%2FKathmandu`,
      withTimeout(),
    );
    if (!res.ok) throw new Error(`open-meteo air history ${res.status}`);
    return parseAirHistory(await res.json(), todayIso);
  } catch (err) {
    console.error('[open-data] air history failed', err instanceof Error ? err.message : err);
    return [];
  }
}

/** WMO weather code → short label (coarse buckets are enough for a chip). */
export function weatherLabel(code: number): string {
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code <= 48) return 'Fog';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers';
  if (code <= 86) return 'Snow showers';
  return 'Thunderstorm';
}

/**
 * Magnitude 6 and above since 1900 in the same box: about twenty events,
 * one small request. Null on failure, so a stored list is never replaced by
 * an empty one.
 */
export async function fetchNepalBigQuakes(): Promise<BigQuake[] | null> {
  try {
    const res = await fetch(bigQuakesUrl(), { ...withTimeout(), headers: UA });
    if (!res.ok) throw new Error(`usgs ${res.status}`);
    const quakes = parseBigQuakes(await res.json());
    // The catalogue has held at least 20 of these for years: fewer is a broken answer.
    return quakes.length >= 15 ? quakes : null;
  } catch (err) {
    console.error('[open-data] large quakes failed', err instanceof Error ? err.message : err);
    return null;
  }
}

/** Nepal + margin bounding box, matching the spec. */
const NEPAL_BBOX = { minlatitude: 26.3, maxlatitude: 30.5, minlongitude: 80.0, maxlongitude: 88.3 };

export async function fetchNepalQuakes(now: Date, days = 90): Promise<Quake[]> {
  try {
    const start = new Date(now.getTime() - days * 86_400_000).toISOString();
    const qs = new URLSearchParams({
      format: 'geojson',
      starttime: start,
      minmagnitude: '4',
      orderby: 'time',
      ...Object.fromEntries(Object.entries(NEPAL_BBOX).map(([k, v]) => [k, String(v)])),
    });
    const res = await fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?${qs}`, withTimeout());
    if (!res.ok) throw new Error(`usgs ${res.status}`);
    return mapUsgsFeatures(await res.json());
  } catch (err) {
    console.error('[open-data] quakes failed', err instanceof Error ? err.message : err);
    return [];
  }
}
