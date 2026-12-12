import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getQuakes } from '@/lib/db/queries/open-data';
import { quakeFeed } from '@/lib/quake-feed';

/**
 * Recent earthquakes as an Atom feed. It reads what is stored (the cron
 * refreshes it every 20 minutes) and never asks USGS itself: feed readers
 * call often.
 */
export async function GET() {
  try {
    const snap = await getQuakes(getDb(getD1Database()));
    return new Response(quakeFeed(snap?.quakes ?? [], snap?.fetchedAt ?? Date.now()), {
      headers: {
        'Content-Type': 'application/atom+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=600, s-maxage=600',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (err) {
    console.error('[data/earthquakes.atom] failed', err);
    return new Response('The feed could not be read just now.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '600' } });
  }
}
