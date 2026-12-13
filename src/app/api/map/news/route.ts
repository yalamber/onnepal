import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNewsSince } from '@/lib/db/queries/daily';
import { NEWS_PIN_HOURS, newsPins } from '@/lib/map/news-pins';

// Public, read-only: the towns that headlines of the last two days name, for the map's "News" layer.
// Headlines are the publishers' (a title and a link back, as on /news); where each is placed is OnNepal's guess
// from its words.

export async function GET() {
  const now = Date.now();
  try {
    const news = await getNewsSince(getDb(getD1Database()), now - NEWS_PIN_HOURS * 3_600_000);
    return NextResponse.json({
      hours: NEWS_PIN_HOURS,
      note: 'Each headline is placed at the town its words name (the first town named; Kathmandu only when no other is). That a story names a town does not mean it happened there. Headlines naming only a district have no pin. The headlines are the publishers\': follow the link to read the story.',
      source: 'Publishers\' own news feeds, as listed at https://onnepal.com/news',
      pins: newsPins(news, now),
    }, { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=600', 'Access-Control-Allow-Origin': '*' } });
  } catch (err) {
    console.error('[api/map/news] failed', err);
    return NextResponse.json({ error: 'News could not be read just now.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
