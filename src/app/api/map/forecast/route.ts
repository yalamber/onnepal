import { forecastCell, openMeteoUrls, parsePointForecast } from '@/lib/map/point-forecast';

/**
 * The forecast for a spot on the map of Nepal: `?lat=&lon=&elev=`. The spot
 * is rounded to its grid cell (a tenth of a degree, 250 m of height), so
 * nearby clicks share one answer, kept for half an hour at the edge and in
 * the browser: Open-Meteo is asked at most once per cell in that time.
 */

const TTL_SECONDS = 30 * 60;
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; OnNepalBot/1.0; +https://onnepal.com)' };

const json = (body: unknown, status: number, cache: string) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': cache } });

/** The Workers cache, where there is one (not in local development). */
function edgeCache(): Cache | null {
  const c = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
  return c?.default ?? null;
}

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const elev = q.get('elev');
  const cell = forecastCell(Number(q.get('lat')), Number(q.get('lon')), elev == null || elev === '' ? null : Number(elev));
  if (!cell) return json({ error: 'Forecasts are for the map of Nepal only.' }, 400, 'public, max-age=86400');

  const cache = edgeCache();
  const cacheKey = new Request(`https://onnepal.com/__cache/map-forecast/${cell.key}`);
  try {
    const hit = await cache?.match(cacheKey);
    if (hit) return hit;
  } catch { /* a cache that will not answer is no reason to fail */ }

  try {
    const urls = openMeteoUrls(cell);
    const opts = () => ({ headers: UA, signal: AbortSignal.timeout(10_000) });
    const [wx, air] = await Promise.all([
      fetch(urls.forecast, opts()).then((r) => (r.ok ? r.json() : null)),
      // The air reading is a bonus: the forecast stands without it.
      fetch(urls.air, opts()).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    const forecast = parsePointForecast(cell, wx, air);
    if (!forecast) return json({ error: 'The forecast is not available just now.' }, 502, 'no-store');
    const res = json({ forecast, source: { name: 'Open-Meteo', url: 'https://open-meteo.com', license: 'CC BY 4.0' } }, 200, `public, max-age=${TTL_SECONDS}, s-maxage=${TTL_SECONDS}`);
    try { await cache?.put(cacheKey, res.clone()); } catch { /* served uncached */ }
    return res;
  } catch (err) {
    console.error('[api/map/forecast] failed', err);
    return json({ error: 'The forecast is not available just now.' }, 502, 'no-store');
  }
}
