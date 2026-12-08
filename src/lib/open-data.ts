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

export interface DatasetSource {
  name: string;
  url: string;
  license: string;
}

export const DATASET_SOURCES: Record<string, DatasetSource> = {
  forex: { name: 'Nepal Rastra Bank', url: 'https://www.nrb.org.np', license: 'Official reference rates, attributed' },
  gold: { name: 'FENEGOSIDA', url: 'https://www.fenegosida.org', license: 'Published trade-body prices, attributed' },
  vegetables: { name: 'Kalimati Fruits & Vegetable Market Development Board', url: 'https://kalimatimarket.gov.np', license: 'Government-published factual prices, attributed' },
  earthquakes: { name: 'USGS Earthquake Hazards Program', url: 'https://earthquake.usgs.gov', license: 'Public domain (US government work)' },
  air: { name: 'Open-Meteo', url: 'https://open-meteo.com', license: 'CC BY 4.0, attributed' },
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

/** Staple mapping: substring of the Nepali name → English label. */
export const VEG_STAPLES: Array<{ match: string; en: string }> = [
  { match: 'गोलभेडा ठूलो', en: 'Tomato (big)' },
  { match: 'गोलभेडा सानो', en: 'Tomato (small)' },
  { match: 'आलु रातो', en: 'Potato (red)' },
  { match: 'आलु सेतो', en: 'Potato (white)' },
  { match: 'प्याज सुकेको', en: 'Onion (dry)' },
  { match: 'काउली', en: 'Cauliflower' },
  { match: 'बन्दा', en: 'Cabbage' },
  { match: 'मूला', en: 'Radish' },
  { match: 'गाजर', en: 'Carrot' },
  { match: 'भन्टा', en: 'Eggplant' },
  { match: 'बोडी', en: 'Cowpea beans' },
  { match: 'काँक्रो', en: 'Cucumber' },
  { match: 'अदुवा', en: 'Ginger' },
  { match: 'लसुन सुकेको', en: 'Garlic (dry)' },
  { match: 'खुर्सानी हरियो', en: 'Chili (green)' },
  { match: 'कागती', en: 'Lemon' },
];

export function stapleEnglishName(nepaliName: string): string | null {
  const hit = VEG_STAPLES.find((s) => nepaliName.includes(s.match));
  return hit ? hit.en : null;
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
