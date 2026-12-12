/**
 * A page per currency Nepal Rastra Bank quotes ("US dollar to Nepali rupee"): the currencies,
 * the day-by-day rates the site keeps, and what is worked out from them. Pure: no fetching here.
 *
 * A rate is rupees for `unit` of the currency (yen are quoted per 10, won and Indian rupees per
 * 100). Buying: what a bank pays for the foreign money. Selling: what it charges for it.
 */
import { fromNpr, toNpr, type Quote } from './convert';

export interface CurrencyPage {
  iso3: string;
  /** The address: the code in lower case. */
  slug: string;
  /** Plain English, as in "1 US dollar". */
  name: string;
  /** "US dollars"; the same word where English has no plural (yen, won, ringgit). */
  plural: string;
  /** Where it is the money, for a sentence: "the money of …". */
  where: string;
  /** The countries in our cities list whose pages convert in it. */
  countries: string[];
  /** How much of it the bank's rate is for: 1, but 10 yen and 100 won or Indian rupees. Held here so a day's rate can be read without today's table. */
  unit: number;
  /** The table of round amounts counts in these: 100 yen at a time, not one. */
  step: number;
}

const page = (iso3: string, name: string, plural: string, where: string, countries: string[], unit = 1, step = 1): CurrencyPage =>
  ({ iso3, slug: iso3.toLowerCase(), name, plural, where, countries, unit, step });

/** In the order the rates table shows them. */
export const CURRENCY_PAGES: readonly CurrencyPage[] = [
  page('USD', 'US dollar', 'US dollars', 'the United States', ['USA']),
  page('GBP', 'British pound', 'British pounds', 'the United Kingdom', ['UK']),
  // Portugal is the one country using the euro that we have a city page for: the heading names what it lists.
  page('EUR', 'euro', 'euros', 'Portugal', ['Portugal']),
  page('AUD', 'Australian dollar', 'Australian dollars', 'Australia', ['Australia']),
  page('CAD', 'Canadian dollar', 'Canadian dollars', 'Canada', ['Canada']),
  page('AED', 'UAE dirham', 'UAE dirhams', 'the United Arab Emirates', ['UAE']),
  page('SAR', 'Saudi riyal', 'Saudi riyals', 'Saudi Arabia', ['Saudi Arabia']),
  page('QAR', 'Qatari riyal', 'Qatari riyals', 'Qatar', ['Qatar']),
  page('KWD', 'Kuwaiti dinar', 'Kuwaiti dinars', 'Kuwait', ['Kuwait']),
  page('OMR', 'Omani rial', 'Omani rials', 'Oman', ['Oman']),
  page('BHD', 'Bahraini dinar', 'Bahraini dinars', 'Bahrain', ['Bahrain']),
  page('SGD', 'Singapore dollar', 'Singapore dollars', 'Singapore', ['Singapore']),
  page('HKD', 'Hong Kong dollar', 'Hong Kong dollars', 'Hong Kong', ['Hong Kong']),
  page('KRW', 'South Korean won', 'South Korean won', 'South Korea', ['South Korea'], 100, 1000),
  page('JPY', 'Japanese yen', 'Japanese yen', 'Japan', ['Japan'], 10, 100),
  page('MYR', 'Malaysian ringgit', 'Malaysian ringgit', 'Malaysia', ['Malaysia']),
  page('INR', 'Indian rupee', 'Indian rupees', 'India', ['India'], 100, 100),
];

const BY_SLUG = new Map(CURRENCY_PAGES.map((c) => [c.slug, c]));
const UNIT = new Map(CURRENCY_PAGES.map((c) => [c.iso3, c.unit]));
/** A rate quoted for another amount than the one we hold for the currency cannot sit beside the days kept. */
const unitFits = (iso3: string, unit: unknown) => typeof unit !== 'number' || !UNIT.has(iso3) || UNIT.get(iso3) === unit;

/** The amount each currency's rate is for, by code. */
export const CURRENCY_UNITS: Readonly<Record<string, number>> = Object.fromEntries(CURRENCY_PAGES.map((c) => [c.iso3, c.unit]));

export function currencyBySlug(slug: string): CurrencyPage | null {
  return BY_SLUG.get(slug.toLowerCase()) ?? null;
}

/** The page for a currency code, if it has one. */
export function currencyPath(iso3: string): string | null {
  const c = BY_SLUG.get(iso3.toLowerCase());
  return c ? `/data/forex/${c.slug}` : null;
}

/** "1 US dollar", "10 Japanese yen", "1,000 US dollars". */
export function unitWords(c: Pick<CurrencyPage, 'name' | 'plural'>, amount: number): string {
  return `${amount.toLocaleString('en-US')} ${amount === 1 ? c.name : c.plural}`;
}

// ---- The days the site keeps ------------------------------------------------

/** One published day: for each currency, the buying and the selling rate. */
export interface ForexDay {
  date: string; // YYYY-MM-DD, the bank's own
  rates: Record<string, [number, number]>;
}

const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/**
 * The bank's answer as days, oldest first, keeping only the currencies asked for. Anything it
 * cannot read is left out; an answer of another shape gives no days. Never throws.
 */
export function parseNrbDays(answer: unknown, keep: ReadonlySet<string>): { days: ForexDay[]; pages: number } {
  const root = (answer && typeof answer === 'object' ? answer : {}) as { data?: { payload?: unknown }; pagination?: { pages?: unknown } };
  const payload = Array.isArray(root.data?.payload) ? root.data.payload : [];
  const days: ForexDay[] = [];
  for (const entry of payload) {
    const e = (entry && typeof entry === 'object' ? entry : {}) as { date?: unknown; rates?: unknown };
    if (!isDay(e.date) || !Array.isArray(e.rates)) continue;
    const rates: ForexDay['rates'] = {};
    for (const r of e.rates as Array<{ currency?: { iso3?: unknown; unit?: unknown }; buy?: unknown; sell?: unknown }>) {
      const iso = r?.currency?.iso3;
      if (typeof iso !== 'string' || !keep.has(iso) || !unitFits(iso, r.currency?.unit)) continue;
      const buy = Number(r.buy);
      const sell = Number(r.sell);
      if (Number.isFinite(buy) && buy > 0 && Number.isFinite(sell) && sell > 0) rates[iso] = [buy, sell];
    }
    if (Object.keys(rates).length) days.push({ date: e.date, rates });
  }
  days.sort((a, b) => a.date.localeCompare(b.date));
  const pages = Number(root.pagination?.pages);
  return { days, pages: Number.isInteger(pages) && pages > 1 ? pages : 1 };
}

/** How many days are kept: a little over a year. */
export const KEEP_DAYS = 400;

/**
 * The stored days with newer ones laid over them: a day in both takes the newer rates, currency
 * by currency. Oldest first, the latest `keep` only. Hands back the stored array itself when
 * nothing changed, so the caller can skip the write.
 */
export function mergeDays(stored: readonly ForexDay[], fresh: readonly ForexDay[], keep = KEEP_DAYS): ForexDay[] {
  const byDate = new Map(stored.map((d) => [d.date, d]));
  let changed = false;
  for (const f of fresh) {
    const old = byDate.get(f.date);
    if (!old) { byDate.set(f.date, f); changed = true; continue; }
    const same = Object.entries(f.rates).every(([iso, [b, s]]) => old.rates[iso]?.[0] === b && old.rates[iso]?.[1] === s);
    if (same) continue;
    byDate.set(f.date, { date: f.date, rates: { ...old.rates, ...f.rates } });
    changed = true;
  }
  if (!changed && stored.length <= keep) return stored as ForexDay[];
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-keep);
}

/** Today's published rates as a day. */
export function dayOf(today: { date: string; rates: Array<{ iso3: string; unit?: number; buy: number; sell: number }> } | null | undefined): ForexDay | null {
  if (!today || !isDay(today.date)) return null;
  const rates: ForexDay['rates'] = {};
  for (const r of today.rates) if (r.buy > 0 && r.sell > 0 && unitFits(r.iso3, r.unit)) rates[r.iso3] = [r.buy, r.sell];
  return Object.keys(rates).length ? { date: today.date, rates } : null;
}

/** The stored days with today's published rates laid over them. */
export function withToday(stored: readonly ForexDay[], today: Parameters<typeof dayOf>[0]): ForexDay[] {
  const d = dayOf(today);
  return d ? mergeDays(stored, [d]) : (stored as ForexDay[]);
}

/**
 * Whether to ask the bank for its own record now: once a day, an hour after a try that got
 * nothing, and not at all in a run where it has just failed to give today's rates. Five minutes'
 * slack, so a cron that fires a moment early does not wait for the next one.
 */
export function backfillDue(store: { backfilledAt: number | null; triedAt: number | null }, nowMs: number, hasToday: boolean): boolean {
  if (!hasToday) return false;
  const due = (at: number | null, hours: number) => at == null || nowMs - at >= hours * 3_600_000 - 300_000;
  return due(store.backfilledAt, 24) && due(store.triedAt, 1);
}

// ---- One currency ------------------------------------------------------------

export interface RatePoint { date: string; buy: number; sell: number }

/** One currency's days, oldest first. */
export function seriesOf(days: readonly ForexDay[], iso3: string): RatePoint[] {
  const out: RatePoint[] = [];
  for (const d of days) {
    const r = Object.hasOwn(d.rates, iso3) ? d.rates[iso3] : undefined;
    if (r) out.push({ date: d.date, buy: r[0], sell: r[1] });
  }
  return out;
}

export interface RateStats {
  latest: RatePoint;
  /** The published day before the latest, and how the buying rate moved since. */
  previous: RatePoint | null;
  dayChange: number | null;
  /** The highest and lowest buying rate in the days given (the earliest day, where several tie). */
  high: RatePoint;
  low: RatePoint;
  from: string;
  days: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function rateStats(points: readonly RatePoint[]): RateStats | null {
  if (points.length === 0) return null;
  const latest = points[points.length - 1];
  const previous = points.length > 1 ? points[points.length - 2] : null;
  let high = points[0];
  let low = points[0];
  for (const p of points) {
    if (p.buy > high.buy) high = p;
    if (p.buy < low.buy) low = p;
  }
  return { latest, previous, dayChange: previous ? round2(latest.buy - previous.buy) : null, high, low, from: points[0].date, days: points.length };
}

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * How the buying rate has moved over `days` days: against the last rate published on or before
 * that day. Null when the days kept do not reach that far back: a change is never measured
 * over a shorter time than it says.
 */
export function changeOver(points: readonly RatePoint[], days: number): { since: RatePoint; change: number; pct: number } | null {
  if (points.length < 2) return null;
  const latest = points[points.length - 1];
  const cut = addDays(latest.date, -days);
  let since: RatePoint | null = null;
  for (const p of points) {
    if (p.date <= cut) since = p; else break;
  }
  // A hole in the days kept: "over 30 days" must not reach back months.
  if (!since || since.date < addDays(cut, -7)) return null;
  return { since, change: round2(latest.buy - since.buy), pct: round2(((latest.buy - since.buy) / since.buy) * 100) };
}

/** True when neither rate moved in the days given (the Indian rupee, which is held fixed). Two days at least. */
export function isFlat(points: readonly RatePoint[]): boolean {
  return points.length > 1 && points.every((p) => p.buy === points[0].buy && p.sell === points[0].sell);
}

// ---- Round amounts -----------------------------------------------------------

const AMOUNTS = [1, 5, 10, 50, 100, 500, 1000, 5000, 10000];
const RUPEES = [1000, 5000, 10000, 25000, 50000, 100000, 500000, 1000000];

/** Round amounts of the currency in rupees, at the buying rate. */
export function amountRows(c: Pick<CurrencyPage, 'step'>, q: Quote): Array<{ amount: number; npr: number }> {
  const out: Array<{ amount: number; npr: number }> = [];
  for (const a of AMOUNTS) {
    const npr = toNpr(a * c.step, q);
    if (npr != null) out.push({ amount: a * c.step, npr });
  }
  return out;
}

/** Round amounts of rupees in the currency, at the selling rate. */
export function rupeeRows(q: Quote): Array<{ npr: number; amount: number }> {
  const out: Array<{ npr: number; amount: number }> = [];
  for (const npr of RUPEES) {
    const amount = fromNpr(npr, q);
    if (amount != null) out.push({ npr, amount });
  }
  return out;
}

// ---- Words -------------------------------------------------------------------

/** "2026-12-11" → "11 December 2026" (or without the year). Anything else is handed back as it came. */
export function dateWords(iso: string, year = true): string {
  if (!isDay(iso)) return iso;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
}
