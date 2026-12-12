import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getEventsBetween } from '@/lib/db/queries/events';
import { FESTIVALS, kathmanduDayIso } from '@/lib/festivals';
import { FESTIVAL_PLACES } from '@/lib/festival-places';
import { citiesBehindNepal, nepalTownCoords } from '@/lib/nepal-cities';
import { WHATS_ON_DAYS, addDays, buildWhatsOn, type EventIn } from '@/lib/whats-on';

// Public, read-only: festivals and events on now or starting soon, with a place where there is one.
//   /api/whats-on            the next 90 days
//   /api/whats-on?days=30    1 to 180 days ahead

const HEADERS = {
  'Cache-Control': 'public, max-age=300, s-maxage=300',
  'Access-Control-Allow-Origin': '*',
};

const DEFAULT_DAYS = WHATS_ON_DAYS;
const MAX_DAYS = 180;

export async function GET(request: NextRequest) {
  const asked = Number(new URL(request.url).searchParams.get('days'));
  const days = Number.isInteger(asked) && asked >= 1 ? Math.min(asked, MAX_DAYS) : DEFAULT_DAYS;
  const now = new Date();
  const today = kathmanduDayIso(now);

  // Festivals are a table in the code; events need the database. Without it, festivals still answer.
  let events: EventIn[] = [];
  let eventsLoaded = true;
  try {
    // From yesterday: an event in a city where it is still yesterday is still on (see buildWhatsOn).
    events = await getEventsBetween(getDb(getD1Database()), addDays(today, -1), addDays(today, days));
  } catch (err) {
    console.error('[api/whats-on] events failed', err);
    eventsLoaded = false;
  }

  const items = buildWhatsOn({ today, days, festivals: FESTIVALS, places: FESTIVAL_PLACES, events, townCoords: nepalTownCoords, behind: new Set(citiesBehindNepal(now)) });
  return NextResponse.json({
    today,
    days,
    eventsLoaded,
    note: 'Festival dates are Nepal dates, set year by year and checked against the published calendar. An event\'s dates are those of its own town; one abroad is listed until its last day ends there. A festival place is a main place to see it, not the only one. An event in a Nepal town is pinned at the centre of that town, not at its venue; one abroad, or in a place we cannot pin, has no place (see its city).',
    sources: {
      festivals: 'https://onnepal.com/festivals',
      events: 'https://onnepal.com/events',
      coordinates: 'Festival places: Wikidata (CC0). Towns: placed by OnNepal.',
    },
    items,
  }, { headers: eventsLoaded ? HEADERS : { ...HEADERS, 'Cache-Control': 'public, max-age=30, s-maxage=30' } });
}
