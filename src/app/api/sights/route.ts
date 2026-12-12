import { NextResponse } from 'next/server';
import { SIGHTS, SIGHTS_BUILT } from '@/lib/sights';

// Public, read-only: places to see in Nepal (the map's Sights layer reads this too).
// The list changes only when the site is rebuilt, so it is cached for a day.
export async function GET() {
  return NextResponse.json({
    built: SIGHTS_BUILT,
    source: { name: 'Wikidata', url: 'https://www.wikidata.org', licence: 'CC0' },
    note: 'Places in Nepal of these kinds that have coordinates in Wikidata and an article in English Wikipedia: not a complete list of anything. `wiki` is the article title. `heritage` is "site" for a UNESCO World Heritage property and "zone" for one of the seven monument zones of the Kathmandu Valley property. `rough` marks a position given only to about a kilometre. `near` and `km` are the nearest town OnNepal lists within 30 km.',
    sights: SIGHTS,
  }, {
    headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400', 'Access-Control-Allow-Origin': '*' },
  });
}
