import { getDb } from '@/lib/db';
import { getD1Database, getJwtSecret } from '@/lib/cloudflare';
import { visitorKey } from '@/lib/helpers/client-key';
import { spendBudget } from '@/lib/db/queries/api-budget';
import { forecastCell, openMeteoUrls, parsePointForecast } from '@/lib/map/point-forecast';

/**
 * The forecast for a spot on the map of Nepal: `?lat=&lon=&elev=`. The spot
 * is rounded to its grid cell (a tenth of a degree, 500 m of height), so
 * nearby clicks share one answer, kept half an hour at the edge.
 *
 * Open-Meteo allows a fixed number of calls a day, shared with the rest of
 * the site, and anyone can call this address. So: only cells that touch
 * Nepal are served, each visitor may open only so many new cells an hour
 * (so one visitor cannot use up everyone's share), new cells are counted
 * against an hourly and a daily budget, and after Open-Meteo refuses or
 * fails nothing more is asked of it for a few minutes.
 */

const TTL_SECONDS = 30 * 60;
/** New cells per hour and per day. Each costs two calls; Open-Meteo allows 5,000 an hour and 10,000 a day. */
const HOURLY_BUDGET = 600;
/** New cells one visitor may open in an hour: far more than clicking around a region needs. */
const VISITOR_HOURLY = 40;
const DAILY_BUDGET = 3000;
const PAUSE_SECONDS = 5 * 60;
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; OnNepalBot/1.0; +https://onnepal.com)' };

const json = (body: unknown, status: number, cache: string) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': cache } });
const busy = () => json({ error: 'The forecast is not available just now. Try again in a few minutes.' }, 503, 'no-store');

/** The Workers cache, where there is one (not in local development). */
function edgeCache(): Cache | null {
  const c = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
  return c?.default ?? null;
}
const cacheUrl = (name: string) => new Request(`https://onnepal.com/__cache/map-forecast/${name}`);

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const elev = q.get('elev');
  const cell = forecastCell(Number(q.get('lat')), Number(q.get('lon')), elev == null || elev === '' ? null : Number(elev));
  if (!cell) return json({ error: 'Forecasts are for the map of Nepal only.' }, 400, 'public, max-age=3600');

  const cache = edgeCache();
  try {
    const hit = await cache?.match(cacheUrl(cell.key));
    // A copy, so nothing downstream tries to change a cached response's headers.
    if (hit) return new Response(hit.body, hit);
    // Open-Meteo refused or failed a moment ago: leave it alone for now.
    if (await cache?.match(cacheUrl('_paused'))) return busy();
  } catch { /* a cache that will not answer is no reason to fail */ }

  const now = new Date();
  const db = getDb(getD1Database());
  const hour = now.toISOString().slice(0, 13);
  // The visitor's own allowance first, so a script sweeping the map runs out of its own share, not everyone's.
  // Counted under a keyed hash of the network address and the hour: the address itself is not stored.
  let visitor = 'unknown';
  try { visitor = await visitorKey(request.headers.get('CF-Connecting-IP'), getJwtSecret(), hour); } catch { /* no secret in this environment: one shared bucket */ }
  if (!(await spendBudget(db, `forecast-visitor:${visitor}`, VISITOR_HOURLY, 2 * 3600))) {
    return json({ error: 'That is a lot of forecasts in one hour. Try again later.' }, 429, 'no-store');
  }
  const allowed = (await spendBudget(db, `forecast:${hour}`, HOURLY_BUDGET, 2 * 3600))
    && (await spendBudget(db, `forecast:${hour.slice(0, 10)}`, DAILY_BUDGET, 2 * 86_400));
  if (!allowed) return busy();

  const pause = async () => {
    try { await cache?.put(cacheUrl('_paused'), new Response('paused', { headers: { 'Cache-Control': `public, s-maxage=${PAUSE_SECONDS}` } })); } catch { /* best effort */ }
  };

  try {
    const urls = openMeteoUrls(cell);
    const [wxRes, air] = await Promise.all([
      fetch(urls.forecast, { headers: UA, signal: AbortSignal.timeout(10_000) }),
      // The air reading is a bonus: the forecast does not wait long for it and stands without it.
      fetch(urls.air, { headers: UA, signal: AbortSignal.timeout(3_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (!wxRes.ok) {
      console.error('[api/map/forecast] open-meteo answered', wxRes.status);
      await pause();
      return busy();
    }
    const forecast = parsePointForecast(cell, await wxRes.json(), air, now.getTime());
    if (!forecast) return busy();
    // Half an hour at the edge; five minutes in the browser, so "now" is never much older than the edge's copy.
    const res = json({ forecast, source: { name: 'Open-Meteo', url: 'https://open-meteo.com', license: 'CC BY 4.0' } }, 200, `public, max-age=300, s-maxage=${TTL_SECONDS}`);
    try { await cache?.put(cacheUrl(cell.key), res.clone()); } catch { /* served uncached */ }
    return res;
  } catch (err) {
    console.error('[api/map/forecast] failed', err);
    await pause();
    return busy();
  }
}
