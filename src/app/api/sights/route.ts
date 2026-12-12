import { NextResponse } from 'next/server';
import { SIGHTS, SIGHTS_BUILT } from '@/lib/sights';

// Public, read-only: places to see in Nepal (the map's Sights layer reads this too).
// The list changes only when the site is rebuilt, so it is cached for a day.
export async function GET() {
  return NextResponse.json({
    built: SIGHTS_BUILT,
    source: { name: 'Wikidata', url: 'https://www.wikidata.org', licence: 'CC0' },
    note: 'Places in Nepal that Wikidata classes as one of these kinds, with coordinates there and an article in English Wikipedia: not a complete list of anything. A position that disagrees with the one in the article by more than 2 km is left out until checked by hand. `wiki` is the article title. `heritage` is "site" for a UNESCO World Heritage property and "zone" for one of the seven monument zones of the Kathmandu Valley property. `rough` marks a position given only to about a kilometre. `near` and `km` are the nearest town OnNepal lists within 20 km, in a straight line. `name` is the title of the article; `ne` is the Nepali name and `alt` other English names, both from Wikidata, where it has them.',
    sights: SIGHTS,
  }, {
    headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400', 'Access-Control-Allow-Origin': '*' },
  });
}
