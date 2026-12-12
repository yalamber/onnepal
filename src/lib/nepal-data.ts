/**
 * Fetchers for the "Nepal Numbers" snapshot: NRB forex, Kathmandu AQI +
 * weather (Open-Meteo), and best-effort gold/silver (FENEGOSIDA scrape).
 *
 * Each fetcher is isolated and returns null on any failure — the snapshot
 * stores whatever succeeded, and the UI omits missing tiles. Never let one
 * flaky upstream take down the whole strip.
 */
import { mergeDays, parseNrbDays, type ForexDay } from './forex-pages';

export interface ForexRate {
  iso3: string;
  name: string;
  unit: number;
  buy: number;
  sell: number;
}

export interface NepalNumbers {
  forex: { date: string; rates: ForexRate[] } | null;
  gold: { fineGoldTola: number; silverTola: number | null } | null;
  kathmandu: { aqi: number; pm25: number; tempC: number; weatherCode: number } | null;
}

const FETCH_TIMEOUT_MS = 8000;

function withTimeout(): { signal: AbortSignal } {
  return { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) };
}

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; OnNepalBot/1.0; +https://onnepal.com)' };

// Currencies we keep (NRB returns ~20; trim to the ones Nepalis + diaspora
// actually check: US/UK/EU/AU plus the big labor-destination currencies).
export const KEEP_CURRENCIES: ReadonlySet<string> = new Set([
  'USD', 'EUR', 'GBP', 'AUD', 'INR', 'AED', 'QAR', 'SAR', 'MYR', 'JPY', 'KRW', 'CAD',
  // Remaining diaspora corridors (NRB publishes all of these):
  'KWD', 'OMR', 'BHD', 'SGD', 'HKD',
]);

export async function fetchForex(now: Date): Promise<NepalNumbers['forex']> {
  try {
    const day = now.toISOString().slice(0, 10);
    const url = `https://www.nrb.org.np/api/forex/v1/rates?page=1&per_page=10&from=${day}&to=${day}`;
    const res = await fetch(url, withTimeout());
    if (!res.ok) throw new Error(`NRB ${res.status}`);
    const data = (await res.json()) as {
      data?: { payload?: Array<{ date: string; rates: Array<{ currency: { iso3: string; name: string; unit: number }; buy: string; sell: string }> }> };
    };
    let payload = data.data?.payload?.[0];
    if (!payload || !payload.rates?.length) {
      // Weekends/holidays can have no row for "today" — fall back to the
      // latest published day in the last week.
      const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
      const res2 = await fetch(`https://www.nrb.org.np/api/forex/v1/rates?page=1&per_page=10&from=${weekAgo}&to=${day}`, withTimeout());
      if (!res2.ok) throw new Error(`NRB fallback ${res2.status}`);
      const data2 = (await res2.json()) as typeof data;
      const days = data2.data?.payload ?? [];
      payload = days[days.length - 1];
    }
    if (!payload?.rates?.length) return null;
    const rates = payload.rates
      .filter((r) => KEEP_CURRENCIES.has(r.currency.iso3))
      .map((r) => ({
        iso3: r.currency.iso3,
        name: r.currency.name,
        unit: r.currency.unit,
        buy: Number(r.buy),
        sell: Number(r.sell),
      }))
      .filter((r) => Number.isFinite(r.sell) && r.sell > 0);
    return rates.length ? { date: payload.date, rates } : null;
  } catch (err) {
    console.error('[nepal-data] forex failed', err instanceof Error ? err.message : err);
    return null;
  }
}

// FENEGOSIDA's site became a JS app (Dec 2026); prices now come from the JSON
// API it calls. rateType strings are the federation's own Nepali labels.
const FENEGOSIDA_API = 'https://api.fenegosida.org/api/website/v1/Dashboard';
const GOLD_TOLA = 'छापावाल सुन (१ तोला)';
const SILVER_TOLA = 'असली चाँदी दर (१ तोला)';

// Sanity bounds: reject values a parse/upstream bug could produce.
const plausibleGold = (n: number) => Number.isFinite(n) && n >= 50_000 && n <= 2_000_000;
const plausibleSilver = (n: number) => Number.isFinite(n) && n > 500 && n < 100_000;

/** Today's per-tola gold/silver from /Dashboard/today. Null unless gold is plausible. */
export function parseFenegosidaToday(payload: unknown): NepalNumbers['gold'] {
  if (!Array.isArray(payload)) return null;
  const rate = (type: string): number | null => {
    const row = payload.find((r) => (r as { rateType?: string })?.rateType === type) as
      | { todayBaseRatePerGram?: number }
      | undefined;
    return typeof row?.todayBaseRatePerGram === 'number' ? row.todayBaseRatePerGram : null;
  };
  const gold = rate(GOLD_TOLA);
  if (gold === null || !plausibleGold(gold)) return null;
  const silver = rate(SILVER_TOLA);
  return { fineGoldTola: gold, silverTola: silver !== null && plausibleSilver(silver) ? silver : null };
}

export interface GoldHistoryPoint {
  day: string; // YYYY-MM-DD
  tola: number;
  silver: number | null;
}

/** Month rows from /Dashboard/monthwisehistory → ascending per-day points. */
export function parseFenegosidaHistory(payload: unknown): GoldHistoryPoint[] {
  if (!Array.isArray(payload)) return [];
  const byDay = new Map<string, { tola?: number; silver?: number }>();
  for (const r of payload as Array<{ todayDate?: string; rateType?: string; baseRatePerGram?: number }>) {
    const day = typeof r?.todayDate === 'string' ? r.todayDate.slice(0, 10) : null;
    if (!day || typeof r.baseRatePerGram !== 'number') continue;
    const entry = byDay.get(day) ?? {};
    if (r.rateType === GOLD_TOLA && plausibleGold(r.baseRatePerGram)) entry.tola = r.baseRatePerGram;
    if (r.rateType === SILVER_TOLA && plausibleSilver(r.baseRatePerGram)) entry.silver = r.baseRatePerGram;
    byDay.set(day, entry);
  }
  return [...byDay.entries()]
    .filter(([, e]) => typeof e.tola === 'number')
    .map(([day, e]) => ({ day, tola: e.tola as number, silver: e.silver ?? null }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

export async function fetchGold(): Promise<NepalNumbers['gold']> {
  try {
    const res = await fetch(`${FENEGOSIDA_API}/today`, { ...withTimeout(), headers: UA });
    if (!res.ok) throw new Error(`fenegosida ${res.status}`);
    const gold = parseFenegosidaToday(await res.json());
    if (!gold) throw new Error('fenegosida payload unrecognized');
    return gold;
  } catch (err) {
    console.error('[nepal-data] gold failed', err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Daily per-tola history for the trailing `months` calendar months (one
 * upstream call per month). [] on any failure.
 */
export async function fetchGoldHistory(now: Date, months = 3): Promise<GoldHistoryPoint[]> {
  try {
    const keys: string[] = [];
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      keys.push(d.toISOString().slice(0, 7));
    }
    const results = await Promise.all(
      keys.map(async (k) => {
        const res = await fetch(`${FENEGOSIDA_API}/monthwisehistory?date=${k}`, { ...withTimeout(), headers: UA });
        return res.ok ? parseFenegosidaHistory(await res.json()) : [];
      }),
    );
    return results.flat().sort((a, b) => a.day.localeCompare(b.day));
  } catch (err) {
    console.error('[nepal-data] gold history failed', err instanceof Error ? err.message : err);
    return [];
  }
}

export async function fetchKathmanduAir(): Promise<NepalNumbers['kathmandu']> {
  try {
    const [aqiRes, wxRes] = await Promise.all([
      fetch('https://air-quality-api.open-meteo.com/v1/air-quality?latitude=27.7172&longitude=85.3240&current=us_aqi,pm2_5&timezone=Asia%2FKathmandu', withTimeout()),
      fetch('https://api.open-meteo.com/v1/forecast?latitude=27.7172&longitude=85.3240&current=temperature_2m,weather_code&timezone=Asia%2FKathmandu', withTimeout()),
    ]);
    if (!aqiRes.ok || !wxRes.ok) throw new Error(`open-meteo ${aqiRes.status}/${wxRes.status}`);
    const aqi = (await aqiRes.json()) as { current?: { us_aqi?: number; pm2_5?: number } };
    const wx = (await wxRes.json()) as { current?: { temperature_2m?: number; weather_code?: number } };
    if (aqi.current?.us_aqi == null || wx.current?.temperature_2m == null) return null;
    return {
      aqi: Math.round(aqi.current.us_aqi),
      pm25: aqi.current.pm2_5 ?? 0,
      tempC: Math.round(wx.current.temperature_2m * 10) / 10,
      weatherCode: wx.current.weather_code ?? 0,
    };
  } catch (err) {
    console.error('[nepal-data] kathmandu air failed', err instanceof Error ? err.message : err);
    return null;
  }
}

export interface ForexHistoryPoint {
  date: string; // YYYY-MM-DD
  buy: number;
  sell: number;
}

/**
 * Historical NRB reference rates for one currency over the trailing window.
 * Fetched at request time by /remit (with route-level revalidation) — the
 * snapshot table only keeps the latest day, and NRB's API serves history
 * directly, so we don't store our own.
 */
export async function fetchForexHistory(
  iso3: string,
  now: Date,
  days = 30,
): Promise<ForexHistoryPoint[]> {
  try {
    const to = now.toISOString().slice(0, 10);
    const from = new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
    const url = `https://www.nrb.org.np/api/forex/v1/rates?page=1&per_page=${days + 5}&from=${from}&to=${to}`;
    const res = await fetch(url, withTimeout());
    if (!res.ok) throw new Error(`NRB history ${res.status}`);
    const data = (await res.json()) as {
      data?: { payload?: Array<{ date: string; rates: Array<{ currency: { iso3: string }; buy: string; sell: string }> }> };
    };
    const days_ = data.data?.payload ?? [];
    const points: ForexHistoryPoint[] = [];
    for (const day of days_) {
      const r = day.rates?.find((x) => x.currency.iso3 === iso3);
      if (!r) continue;
      const buy = Number(r.buy);
      const sell = Number(r.sell);
      if (!Number.isFinite(sell) || sell <= 0) continue;
      points.push({ date: day.date, buy, sell });
    }
    points.sort((a, b) => a.date.localeCompare(b.date));
    return points;
  } catch (err) {
    console.error('[nepal-data] forex history failed', err instanceof Error ? err.message : err);
    return [];
  }
}

/**
 * Every kept currency's rates for the trailing days, oldest first: one request to the bank (two
 * or three if it pages the answer). If the long request fails, the month-long one the site has
 * always made is tried instead. [] when the bank gives nothing; never throws.
 */
export async function fetchForexDays(now: Date, days = 95): Promise<ForexDay[]> {
  const to = now.toISOString().slice(0, 10);
  const ask = async (span: number, perPage: number, page: number) => {
    const from = new Date(now.getTime() - span * 86_400_000).toISOString().slice(0, 10);
    const res = await fetch(`https://www.nrb.org.np/api/forex/v1/rates?page=${page}&per_page=${perPage}&from=${from}&to=${to}`, { signal: AbortSignal.timeout(12_000), headers: UA });
    if (!res.ok) throw new Error(`NRB days ${res.status}`);
    return parseNrbDays(await res.json(), KEEP_CURRENCIES);
  };
  try {
    const first = await ask(days, 100, 1);
    let all = first.days;
    for (let page = 2; page <= Math.min(first.pages, 3); page++) all = mergeDays(all, (await ask(days, 100, page)).days);
    if (all.length > 0) return all;
  } catch (err) {
    console.error('[nepal-data] forex days failed, trying a month', err instanceof Error ? err.message : err);
  }
  try {
    return (await ask(30, 35, 1)).days;
  } catch (err) {
    console.error('[nepal-data] forex month failed', err instanceof Error ? err.message : err);
    return [];
  }
}

export async function fetchNepalNumbers(now: Date): Promise<NepalNumbers> {
  const [forex, gold, kathmandu] = await Promise.all([
    fetchForex(now),
    fetchGold(),
    fetchKathmanduAir(),
  ]);
  return { forex, gold, kathmandu };
}

/** US-AQI bands → label + tone used by the UI. */
export function aqiLabel(aqi: number): { label: string; tone: 'good' | 'moderate' | 'bad' } {
  if (aqi <= 50) return { label: 'Good', tone: 'good' };
  if (aqi <= 100) return { label: 'Moderate', tone: 'moderate' };
  if (aqi <= 150) return { label: 'Unhealthy (sensitive)', tone: 'bad' };
  if (aqi <= 200) return { label: 'Unhealthy', tone: 'bad' };
  if (aqi <= 300) return { label: 'Very unhealthy', tone: 'bad' };
  return { label: 'Hazardous', tone: 'bad' };
}
