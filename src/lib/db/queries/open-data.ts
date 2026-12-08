import { eq, and, gte, asc, sql } from 'drizzle-orm';
import { dataSnapshots, dataHistory } from '../schema';
import type { Database } from '../index';
import { fetchKalimatiPrices, fetchNepalQuakes, fetchAirHistory, stapleEnglishName, type VegPrice, type Quake, type AirHistoryPoint } from '@/lib/open-data';
import { fetchForexHistory, fetchGoldHistory, type ForexHistoryPoint, type GoldHistoryPoint } from '@/lib/nepal-data';
import type { NumbersSnapshot } from './daily';
import { kathmanduDayIso } from '@/lib/festivals';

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

// ---- Gold history (FENEGOSIDA's own daily series, snapshot-gated) ----------

const GOLD_HIST_KEY = 'gold-history';
const GOLD_HIST_STALE_SECONDS = 6 * 60 * 60; // the federation sets one rate per day

/** ~3 months of daily per-tola gold/silver, from the upstream's history API. */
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
