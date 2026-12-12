import { fetchNeighbours } from '@/lib/neighbours-fetch';
import { isWholeAnswer, type NeighbourRow } from '@/lib/neighbours';
import seed from '@/lib/neighbours-seed.json';

/** The World Bank's answer of 12 December 2026, for the days before the cron's first one arrives. */
const NEIGHBOURS_SEED = seed as unknown as { fetchedAt: number; rows: NeighbourRow[] };
import { eq, and, gte, asc, sql } from 'drizzle-orm';
import { dataSnapshots, dataHistory } from '../schema';
import type { Database } from '../index';
import type { BigQuake } from '@/lib/big-quakes';
import { fetchNepalBigQuakes, fetchKalimatiPrices, fetchNepalQuakes, fetchAirHistory, stapleEnglishName, type VegPrice, type Quake, type AirHistoryPoint } from '@/lib/open-data';
import { fetchForexDays, fetchForexHistory, fetchGoldHistory, type ForexHistoryPoint, type GoldHistoryPoint, type NepalNumbers } from '@/lib/nepal-data';
import { backfillDue, mergeDays, withToday, type ForexDay } from '@/lib/forex-pages';
import type { NumbersSnapshot } from './daily';
import { kathmanduDayIso } from '@/lib/festivals';
import { fetchRiverFlows } from '@/lib/rivers/fetch';
import { riverToday, type RiverFlow } from '@/lib/rivers';
import { spendBudget } from './api-budget';
import {
  fetchNocFuel, fetchNepalWeather, fetchWorldBank, fetchNepalFires, WB_SOCIETY,
  type FuelData, type PlaceWeather, type Indicator, type Hotspot,
} from '@/lib/open-data-extra';

/**
 * Open-data layer: refresh pipelines (cron + SWR fallbacks) and reads for
 * the /data pages and /api/data. Follows the daily.ts conventions: snapshots
 * in data_snapshots, SWR get*Fresh that serves stale over empty, and daily
 * history rows in data_history keyed by the Kathmandu civil day.
 */

const KALIMATI_KEY = 'kalimati';
const QUAKES_KEY = 'quakes';
const KALIMATI_STALE_SECONDS = 6 * 60 * 60; // market publishes daily
const QUAKES_STALE_SECONDS = 60 * 60;

export interface KalimatiSnapshot {
  rows: VegPrice[];
  fetchedAt: number; // ms
}

export interface QuakesSnapshot {
  quakes: Quake[];
  fetchedAt: number; // ms
}

/** 'Tomato, big (Indian)' → 'veg:tomato-big-indian' */
export function historyKeyForStaple(nameEn: string): string {
  const slug = nameEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `veg:${slug}`;
}

// ---- Snapshot plumbing (shared shape with daily.ts) -------------------------

function toMs(v: Date | number): number {
  return v instanceof Date ? v.getTime() : Number(v);
}

async function readSnapshot<T>(db: Database, key: string): Promise<(T & { fetchedAt: number }) | null> {
  const rows = await db.select().from(dataSnapshots).where(eq(dataSnapshots.key, key)).limit(1);
  const r = rows[0];
  if (!r) return null;
  try {
    return { ...(JSON.parse(r.payload) as T), fetchedAt: toMs(r.fetchedAt) };
  } catch {
    return null;
  }
}

async function writeSnapshot(db: Database, key: string, payload: object, now: Date): Promise<void> {
  await db
    .insert(dataSnapshots)
    .values({ key, payload: JSON.stringify(payload), fetchedAt: now })
    .onConflictDoUpdate({
      target: dataSnapshots.key,
      set: { payload: sql`excluded.payload`, fetchedAt: sql`excluded.fetched_at` },
    });
}

function isStale(fetchedAt: number | undefined, staleSeconds: number): boolean {
  if (!fetchedAt) return true;
  return Date.now() - fetchedAt > staleSeconds * 1000;
}

// ---- History ----------------------------------------------------------------

async function upsertHistoryRow(db: Database, key: string, day: string, payload: Record<string, number | null>): Promise<void> {
  await db
    .insert(dataHistory)
    .values({ key, day, payload: JSON.stringify(payload) })
    .onConflictDoUpdate({
      target: [dataHistory.key, dataHistory.day],
      set: { payload: sql`excluded.payload` },
    });
}

export async function getHistory(
  db: Database,
  key: string,
  days: number,
): Promise<Array<{ day: string; payload: Record<string, number | null> }>> {
  const since = kathmanduDayIso(new Date(Date.now() - days * 86_400_000));
  const rows = await db
    .select()
    .from(dataHistory)
    .where(and(eq(dataHistory.key, key), gte(dataHistory.day, since)))
    .orderBy(asc(dataHistory.day));
  const out: Array<{ day: string; payload: Record<string, number | null> }> = [];
  for (const r of rows) {
    try {
      out.push({ day: r.day, payload: JSON.parse(r.payload) as Record<string, number | null> });
    } catch {
      // skip corrupt row
    }
  }
  return out;
}

// ---- Kalimati ----------------------------------------------------------------

/** Fetch + snapshot + staple history. Returns row count (0 = upstream down). */
export async function refreshKalimati(db: Database, now: Date): Promise<number> {
  const rows = await fetchKalimatiPrices();
  if (rows.length === 0) return 0; // keep last good snapshot
  await writeSnapshot(db, KALIMATI_KEY, { rows }, now);
  const day = kathmanduDayIso(now);
  for (const r of rows) {
    if (!r.nameEn) continue;
    await upsertHistoryRow(db, historyKeyForStaple(r.nameEn), day, { avg: r.avg, min: r.min, max: r.max });
  }
  return rows.length;
}

export async function getKalimati(db: Database): Promise<KalimatiSnapshot | null> {
  const snap = await readSnapshot<{ rows: VegPrice[] }>(db, KALIMATI_KEY);
  if (!snap) return null;
  // Labels are re-derived on read, so mapping fixes apply to already-cached
  // snapshots instead of waiting for the next upstream fetch.
  return { ...snap, rows: snap.rows.map((r) => ({ ...r, nameEn: stapleEnglishName(r.name) })) };
}

export async function getKalimatiFresh(db: Database, now: Date): Promise<KalimatiSnapshot | null> {
  const snap = await getKalimati(db);
  if (!isStale(snap?.fetchedAt, KALIMATI_STALE_SECONDS)) return snap;
  try {
    const n = await refreshKalimati(db, now);
    return n > 0 ? getKalimati(db) : snap; // stale beats empty
  } catch (err) {
    console.error('[open-data] kalimati refresh failed, serving stale', err);
    return snap;
  }
}

// ---- Quakes -------------------------------------------------------------------

export async function refreshQuakes(db: Database, now: Date): Promise<number> {
  const quakes = await fetchNepalQuakes(now);
  // [] can legitimately mean "no M≥4 quakes in 90 days"; USGS failure also
  // returns []. Write only when nonempty OR no snapshot exists yet, so a
  // transient API failure never wipes a good list.
  const existing = await readSnapshot<{ quakes: Quake[] }>(db, QUAKES_KEY);
  if (quakes.length === 0 && existing) return existing.quakes.length;
  await writeSnapshot(db, QUAKES_KEY, { quakes }, now);
  return quakes.length;
}

export async function getQuakes(db: Database): Promise<QuakesSnapshot | null> {
  return readSnapshot<{ quakes: Quake[] }>(db, QUAKES_KEY);
}

export async function getQuakesFresh(db: Database, now: Date): Promise<QuakesSnapshot | null> {
  const snap = await getQuakes(db);
  if (!isStale(snap?.fetchedAt, QUAKES_STALE_SECONDS)) return snap;
  try {
    await refreshQuakes(db, now);
    return (await getQuakes(db)) ?? snap;
  } catch (err) {
    console.error('[open-data] quakes refresh failed, serving stale', err);
    return snap;
  }
}

// ---- USD forex history (snapshot-gated) ---------------------------------------

const FOREX_HIST_KEY = 'forex-history-usd';
const FOREX_HIST_STALE_SECONDS = 60 * 60; // NRB publishes one rate per day

/**
 * 30-day USD history for the API, snapshot-gated so request traffic never
 * proxies 1:1 to nrb.org.np (the page uses ISR; the API would otherwise be
 * an ungated upstream fetch per request).
 */
/** The stored dollar history, however old: for the homepage, which never waits on an outside service. */
export async function getUsdHistoryCached(db: Database): Promise<ForexHistoryPoint[]> {
  return (await readSnapshot<{ points: ForexHistoryPoint[] }>(db, FOREX_HIST_KEY))?.points ?? [];
}

export async function getUsdHistoryFresh(db: Database, now: Date): Promise<ForexHistoryPoint[]> {
  const snap = await readSnapshot<{ points: ForexHistoryPoint[] }>(db, FOREX_HIST_KEY);
  if (snap && !isStale(snap.fetchedAt, FOREX_HIST_STALE_SECONDS)) return snap.points;
  try {
    const fresh = await fetchForexHistory('USD', now, 30);
    if (fresh.length > 0) {
      await writeSnapshot(db, FOREX_HIST_KEY, { points: fresh }, now);
      return fresh;
    }
  } catch (err) {
    console.error('[open-data] usd history refresh failed, serving stale', err);
  }
  return snap?.points ?? [];
}

// ---- Every currency, day by day (the currency pages) -------------------------

const FOREX_DAYS_KEY = 'forex-days';

interface ForexDaysStore { days: ForexDay[]; backfilledAt: number | null; triedAt: number | null }

/** The days kept, oldest first. Reads the store only: a page never waits on the bank. */
export async function getForexDays(db: Database): Promise<ForexDay[]> {
  const snap = await readSnapshot<ForexDaysStore>(db, FOREX_DAYS_KEY);
  return Array.isArray(snap?.days) ? snap.days : [];
}

/**
 * Called by the cron with the rates it has just fetched: today's are laid over the days kept,
 * so the record grows by itself. Once a day the bank is also asked for its last three months,
 * which fills the days before the site began keeping them and takes in any correction (see
 * `backfillDue`: an hour's wait after a try that got nothing). Writes
 * only when something changed. Returns how many days are kept.
 */
export async function syncForexDays(db: Database, today: NepalNumbers['forex'], now: Date): Promise<number> {
  const snap = await readSnapshot<ForexDaysStore>(db, FOREX_DAYS_KEY);
  const stored: ForexDaysStore = { days: Array.isArray(snap?.days) ? snap.days : [], backfilledAt: snap?.backfilledAt ?? null, triedAt: snap?.triedAt ?? null };
  let days = withToday(stored.days, today);
  let { backfilledAt, triedAt } = stored;
  if (backfillDue(stored, now.getTime(), !!today)) {
    triedAt = now.getTime();
    const fresh = await fetchForexDays(now);
    if (fresh.length > 0) {
      // The bank's own record corrects the days kept; today's rates, read in this same run, go on top.
      days = withToday(mergeDays(days, fresh), today);
      backfilledAt = now.getTime();
    }
  }
  if (days !== stored.days || backfilledAt !== stored.backfilledAt || triedAt !== stored.triedAt) {
    await writeSnapshot(db, FOREX_DAYS_KEY, { days, backfilledAt, triedAt } satisfies ForexDaysStore, now);
  }
  return days.length;
}

// ---- Gold history (FENEGOSIDA's own daily series, snapshot-gated) ----------

const GOLD_HIST_KEY = 'gold-history';
const GOLD_HIST_STALE_SECONDS = 6 * 60 * 60; // the federation sets one rate per day

/** ~3 months of daily per-tola gold/silver, from the upstream's history API. */
/** The stored gold and silver history, however old: for the homepage. */
export async function getGoldHistoryCached(db: Database): Promise<GoldHistoryPoint[]> {
  return (await readSnapshot<{ points: GoldHistoryPoint[] }>(db, GOLD_HIST_KEY))?.points ?? [];
}

export async function getGoldHistoryFresh(db: Database, now: Date): Promise<GoldHistoryPoint[]> {
  const snap = await readSnapshot<{ points: GoldHistoryPoint[] }>(db, GOLD_HIST_KEY);
  if (snap && !isStale(snap.fetchedAt, GOLD_HIST_STALE_SECONDS)) return snap.points;
  try {
    const fresh = await fetchGoldHistory(now, 3);
    if (fresh.length > 0) {
      await writeSnapshot(db, GOLD_HIST_KEY, { points: fresh }, now);
      return fresh;
    }
  } catch (err) {
    console.error('[open-data] gold history refresh failed, serving stale', err);
  }
  return snap?.points ?? [];
}

// ---- Air history (Open-Meteo hourly → daily means, snapshot-gated) --------

const AIR_HIST_KEY = 'air-history';
const AIR_HIST_STALE_SECONDS = 6 * 60 * 60; // only completed days change it

/** ~3 months of daily-average Kathmandu AQI/PM2.5. */
export async function getAirHistoryFresh(db: Database, now: Date): Promise<AirHistoryPoint[]> {
  const snap = await readSnapshot<{ points: AirHistoryPoint[] }>(db, AIR_HIST_KEY);
  if (snap && !isStale(snap.fetchedAt, AIR_HIST_STALE_SECONDS)) return snap.points;
  try {
    const fresh = await fetchAirHistory(kathmanduDayIso(now));
    if (fresh.length > 0) {
      await writeSnapshot(db, AIR_HIST_KEY, { points: fresh }, now);
      return fresh;
    }
  } catch (err) {
    console.error('[open-data] air history refresh failed, serving stale', err);
  }
  return snap?.points ?? [];
}

// ---- Gold/air history from the numbers snapshot -------------------------------

/** Record today's gold + air figures from the (just-refreshed) numbers snapshot. */
export async function recordNumbersHistory(db: Database, snap: NumbersSnapshot, now: Date): Promise<void> {
  const day = kathmanduDayIso(now);
  if (snap.numbers.gold) {
    await upsertHistoryRow(db, 'gold', day, {
      tola: snap.numbers.gold.fineGoldTola,
      silver: snap.numbers.gold.silverTola,
    });
  }
  if (snap.numbers.kathmandu) {
    await upsertHistoryRow(db, 'air', day, {
      aqi: snap.numbers.kathmandu.aqi,
      tempC: snap.numbers.kathmandu.tempC,
    });
  }
}

// ---- Generic snapshot-gated datasets (fuel, weather, World Bank, fires) ------

/**
 * Serve the cached snapshot while it's fresh; otherwise fetch, store, and
 * return the new one. A fetcher returns null on upstream failure (it never
 * throws), and then the stale snapshot is served — stale beats empty.
 */
async function getDatasetFresh<T extends object>(
  db: Database,
  key: string,
  staleSeconds: number,
  fetcher: () => Promise<T | null>,
  now: Date,
): Promise<(T & { fetchedAt: number }) | null> {
  const snap = await readSnapshot<T>(db, key);
  if (snap && !isStale(snap.fetchedAt, staleSeconds)) return snap;
  try {
    const fresh = await fetcher();
    if (fresh) {
      await writeSnapshot(db, key, fresh, now);
      return { ...fresh, fetchedAt: now.getTime() };
    }
  } catch (err) {
    console.error(`[open-data] ${key} refresh failed, serving stale`, err);
  }
  return snap;
}

export type FuelSnapshot = FuelData & { fetchedAt: number };
export type NepalWeatherSnapshot = { places: PlaceWeather[]; fetchedAt: number };
export type EconomySnapshot = { indicators: Indicator[]; fetchedAt: number };
export type FiresSnapshot = { hotspots: Hotspot[]; fetchedAt: number };
export type RiversSnapshot = { flows: RiverFlow[]; fetchedAt: number };

export function getFuelFresh(db: Database, now: Date): Promise<FuelSnapshot | null> {
  return getDatasetFresh(db, 'fuel', 6 * 60 * 60, () => fetchNocFuel(kathmanduDayIso(now)), now);
}

export function getNepalWeatherFresh(db: Database, now: Date): Promise<NepalWeatherSnapshot | null> {
  return getDatasetFresh(db, 'nepal-weather', 60 * 60, async () => {
    const places = await fetchNepalWeather();
    return places.length > 0 ? { places } : null;
  }, now);
}

export function getEconomyFresh(db: Database, now: Date): Promise<EconomySnapshot | null> {
  // The World Bank revises a few times a year; weekly is plenty.
  return getDatasetFresh(db, 'worldbank', 7 * 24 * 60 * 60, async () => {
    const indicators = await fetchWorldBank();
    return indicators.length > 0 ? { indicators } : null;
  }, now);
}

const MAX_STORED_HOTSPOTS = 4000; // keeps the snapshot row well under D1 limits in peak fire season

/**
 * Last 7 days of hotspots. Each fetch also records per-day counts for the
 * days the 7-day file covers completely (not its first or the current day),
 * so the history fills in by itself and late satellite passes are re-counted.
 */
export function getFiresFresh(db: Database, now: Date): Promise<FiresSnapshot | null> {
  return getDatasetFresh(db, 'fires', 3 * 60 * 60, async () => {
    const hotspots = await fetchNepalFires();
    if (!hotspots) return null;
    const counts = new Map<string, number>();
    for (const h of hotspots) {
      const day = kathmanduDayIso(new Date(h.timeMs));
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    // Days -5..-1: safely inside the file's 7×24h window whatever the hour.
    const today = kathmanduDayIso(now);
    for (let t = now.getTime() - 5 * 86_400_000; t < now.getTime(); t += 86_400_000) {
      const day = kathmanduDayIso(new Date(t));
      if (day >= today) continue;
      await upsertHistoryRow(db, 'fires', day, { count: counts.get(day) ?? 0 });
    }
    return { hotspots: hotspots.slice(0, MAX_STORED_HOTSPOTS) };
  }, now);
}

/** Health, schooling, work and land from the World Bank: revised a few times a year, so weekly. */
export function getSocietyFresh(db: Database, now: Date): Promise<EconomySnapshot | null> {
  return getDatasetFresh(db, 'worldbank-society', 7 * 24 * 60 * 60, async () => {
    const indicators = await fetchWorldBank(WB_SOCIETY);
    // The service now and then answers with nothing: most of the set, or it is not kept.
    return indicators.length >= WB_SOCIETY.length - 3 ? { indicators } : null;
  }, now);
}
export const getSocietyCached = (db: Database) => readSnapshot<{ indicators: Indicator[] }>(db, 'worldbank-society');
/** Stored, however old; an empty store asks the World Bank at most twice an hour site-wide. */
export async function getSocietyForPage(db: Database, now: Date): Promise<EconomySnapshot | null> {
  const cached = await getSocietyCached(db);
  if (cached) return cached;
  return (await spendBudget(db, `society-cold:${now.toISOString().slice(0, 13)}`, 2, 2 * 3600)) ? getSocietyFresh(db, now) : null;
}

export type NeighboursSnapshot = { rows: NeighbourRow[]; fetchedAt: number };

/** Nepal beside its neighbours, from the World Bank: weekly, like the other indicators. A thin answer is not kept. */
export function getNeighboursFresh(db: Database, now: Date): Promise<NeighboursSnapshot | null> {
  return getDatasetFresh(db, 'worldbank-neighbours', 7 * 24 * 60 * 60, async () => {
    const rows = await fetchNeighbours(now);
    return rows ? { rows } : null;
  }, now);
}
export const getNeighboursCached = (db: Database) => readSnapshot<{ rows: NeighbourRow[] }>(db, 'worldbank-neighbours');
/**
 * Stored, however old. A page never asks the World Bank itself: an answer it
 * has not given lately can take over a minute, and on some days it does not
 * come at all. Until the cron has stored one, the page shows the answer of
 * the day the page was built, kept in the repository with its own date.
 */
export async function getNeighboursForPage(db: Database): Promise<NeighboursSnapshot | null> {
  const cached = await getNeighboursCached(db).catch(() => null);
  if (cached && isWholeAnswer(cached.rows)) return cached;
  return isWholeAnswer(NEIGHBOURS_SEED.rows) ? { rows: NEIGHBOURS_SEED.rows, fetchedAt: NEIGHBOURS_SEED.fetchedAt } : null;
}

export type BigQuakesSnapshot = { quakes: BigQuake[]; fetchedAt: number };

/** The large earthquakes since 1900. The list changes when one strikes or the catalogue is revised: weekly is plenty. */
export function getBigQuakesFresh(db: Database, now: Date): Promise<BigQuakesSnapshot | null> {
  return getDatasetFresh(db, 'quakes-big', 7 * 24 * 60 * 60, async () => {
    const quakes = await fetchNepalBigQuakes();
    return quakes ? { quakes } : null;
  }, now);
}
export const getBigQuakesCached = (db: Database) => readSnapshot<{ quakes: BigQuake[] }>(db, 'quakes-big');
/**
 * Stored, however old. Only an empty store asks the catalogue, and then at
 * most twice an hour site-wide: with the catalogue down, every visitor to
 * the earthquakes page and JSON would otherwise wait on it.
 */
export async function getBigQuakesForPage(db: Database, now: Date): Promise<BigQuakesSnapshot | null> {
  const cached = await getBigQuakesCached(db);
  if (cached) return cached;
  return (await spendBudget(db, `quakes-big-cold:${now.toISOString().slice(0, 13)}`, 2, 2 * 3600)) ? getBigQuakesFresh(db, now) : null;
}

/** Modelled river flows. The model runs once a day; every six hours is plenty. */
export function getRiversFresh(db: Database, now: Date): Promise<RiversSnapshot | null> {
  return getDatasetFresh(db, 'rivers', 6 * 60 * 60, async () => {
    const flows = await fetchRiverFlows(riverToday(now));
    return flows ? { flows } : null;
  }, now);
}

// Cached-only reads for surfaces that must never wait on an upstream
// (homepage, catalog): the cron keeps these warm.
export const getFuelCached = (db: Database) => readSnapshot<FuelData>(db, 'fuel');
export const getNepalWeatherCached = (db: Database) => readSnapshot<{ places: PlaceWeather[] }>(db, 'nepal-weather');
export const getEconomyCached = (db: Database) => readSnapshot<{ indicators: Indicator[] }>(db, 'worldbank');
export const getFiresCached = (db: Database) => readSnapshot<{ hotspots: Hotspot[] }>(db, 'fires');
export const getRiversCached = (db: Database) => readSnapshot<{ flows: RiverFlow[] }>(db, 'rivers');

/**
 * For slow upstreams (FIRMS ~1.3 MB, World Bank): pages serve whatever is
 * cached, however old, and leave refreshing to the cron. Only an empty cache
 * makes a reader wait on the upstream.
 */
export async function getFiresForPage(db: Database, now: Date): Promise<FiresSnapshot | null> {
  return (await getFiresCached(db)) ?? getFiresFresh(db, now);
}

/**
 * The stored flows, however old (the page decides what is too old to show).
 * Only an empty store asks the service, and then at most twice an hour
 * across the whole site: the request is twenty rivers' worth of an
 * allowance shared with the weather, and until the first answer is stored
 * every visitor would otherwise send one.
 */
export async function getRiversForPage(db: Database, now: Date): Promise<RiversSnapshot | null> {
  const cached = await getRiversCached(db);
  if (cached) return cached;
  const hour = now.toISOString().slice(0, 13);
  return (await spendBudget(db, `rivers-cold:${hour}`, 2, 2 * 3600)) ? getRiversFresh(db, now) : null;
}

export async function getEconomyForPage(db: Database, now: Date): Promise<EconomySnapshot | null> {
  return (await getEconomyCached(db)) ?? getEconomyFresh(db, now);
}
