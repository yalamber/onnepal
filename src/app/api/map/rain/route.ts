import { NextResponse } from 'next/server';
import { parseRainDomain, rainDomainUrl } from '@/lib/map/rain';

// Public, read-only: the newest half hour of NASA's satellite rain estimate that NASA's imagery service
// holds, for the map's "Rain" layer. The tiles themselves come straight from NASA.

export async function GET() {
  const now = Date.now();
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  try {
    const res = await fetch(rainDomainUrl(day(now - 2 * 86_400_000), day(now)), {
      headers: { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com/about)' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`GIBS ${res.status}`);
    const time = parseRainDomain(await res.text());
    if (!time) throw new Error('no time in the answer');
    return NextResponse.json(
      { time, source: 'NASA GPM IMERG (early run), 30-minute average, via NASA GIBS' },
      { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=600', 'Access-Control-Allow-Origin': '*' } },
    );
  } catch (err) {
    console.error('[api/map/rain] failed', err);
    return NextResponse.json({ error: 'NASA\'s rain picture could not be read just now.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
