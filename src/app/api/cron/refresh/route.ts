import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getD1Database, getJwtSecret } from '@/lib/cloudflare';
import { refreshNews, refreshNumbers } from '@/lib/db/queries/daily';
import {
  refreshKalimati, refreshQuakes, recordNumbersHistory, syncForexDays,
  getFuelFresh, getNepalWeatherFresh, getEconomyFresh, getFiresFresh, getRiversFresh, getBigQuakesFresh, getSocietyFresh, getNeighboursFresh,
} from '@/lib/db/queries/open-data';
import { officeCheckDaily } from '@/lib/offices/check';

// Internal refresh endpoint, invoked by the worker's `scheduled` handler
// (see worker/index.ts) via an in-process synthetic request. Guarded by the
// JWT_SECRET — external callers can't trigger upstream fetch storms.
//
// Constant-time-ish comparison isn't critical here (the secret is long and
// random, and a failed guess costs the attacker a 401), but don't log it.

export async function POST(request: NextRequest) {
  const provided = request.headers.get('x-cron-secret');
  let expected: string;
  try {
    expected = getJwtSecret();
  } catch {
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 });
  }
  if (!provided || provided !== expected) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const startedAt = Date.now();
  const db = getDb(getD1Database());
  const now = new Date();

  // Heavy upstreams run from their own hourly trigger (see worker/index.ts).
  if (request.nextUrl.searchParams.get('group') === 'heavy') {
    const [economy, fires, rivers, bigQuakes, society, neighbours] = await Promise.allSettled([getEconomyFresh(db, now), getFiresFresh(db, now), getRiversFresh(db, now), getBigQuakesFresh(db, now), getSocietyFresh(db, now), getNeighboursFresh(db, now)]);
    const describe = (r: PromiseSettledResult<{ fetchedAt: number } | null>) =>
      r.status === 'fulfilled'
        ? r.value ? `fetched ${Math.round((Date.now() - r.value.fetchedAt) / 60000)} min ago` : 'no data'
        : `error: ${String(r.reason)}`;
    // The daily check of who holds office (once a Nepal day; it tells the admins when it finds something new).
    const officeCheck = await officeCheckDaily(db, now).catch((e) => `error: ${String(e)}`);
    const summary = { tookMs: Date.now() - startedAt, economy: describe(economy), fires: describe(fires), rivers: describe(rivers), bigQuakes: describe(bigQuakes), society: describe(society), neighbours: describe(neighbours), officeCheck };
    console.log('[cron/refresh heavy]', JSON.stringify(summary));
    return NextResponse.json(summary);
  }

  const [newsResult, numbersResult, kalimatiResult, quakesResult, ...gated] = await Promise.allSettled([
    refreshNews(db),
    refreshNumbers(db, now),
    refreshKalimati(db, now),
    refreshQuakes(db, now),
    // Snapshot-gated: each only hits its upstream once its snapshot is stale
    // (fuel 6h, weather 1h).
    getFuelFresh(db, now),
    getNepalWeatherFresh(db, now),
  ]);
  const gatedNames = ['fuel', 'weather'];

  // Gold/air daily history rides on the numbers refresh.
  if (numbersResult.status === 'fulfilled') {
    try {
      await recordNumbersHistory(db, numbersResult.value, now);
    } catch (err) {
      console.error('[cron/refresh] history record failed', err);
    }
  }

  // Every currency's rates, day by day, ride on it too (the currency pages read them).
  let forexDays: number | string = 'skipped';
  if (numbersResult.status === 'fulfilled') {
    try {
      forexDays = await syncForexDays(db, numbersResult.value.numbers.forex, now);
    } catch (err) {
      forexDays = `error: ${String(err)}`;
      console.error('[cron/refresh] forex days failed', err);
    }
  }

  const summary = {
    tookMs: Date.now() - startedAt,
    forexDays,
    news: newsResult.status === 'fulfilled' ? newsResult.value : `error: ${String(newsResult.reason)}`,
    numbers:
      numbersResult.status === 'fulfilled'
        ? {
            forex: !!numbersResult.value.numbers.forex,
            gold: !!numbersResult.value.numbers.gold,
            kathmandu: !!numbersResult.value.numbers.kathmandu,
          }
        : `error: ${String(numbersResult.reason)}`,
    kalimati: kalimatiResult.status === 'fulfilled' ? kalimatiResult.value : `error: ${String(kalimatiResult.reason)}`,
    quakes: quakesResult.status === 'fulfilled' ? quakesResult.value : `error: ${String(quakesResult.reason)}`,
    ...Object.fromEntries(
      gated.map((r, i) => [
        gatedNames[i],
        r.status === 'fulfilled'
          ? r.value ? `fetched ${Math.round((Date.now() - r.value.fetchedAt) / 60000)} min ago` : 'no data'
          : `error: ${String(r.reason)}`,
      ]),
    ),
  };
  console.log('[cron/refresh]', JSON.stringify(summary));
  return NextResponse.json(summary);
}
