import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getEventsBetween } from '@/lib/db/queries/events';
import { FESTIVALS, kathmanduDayIso } from '@/lib/festivals';
import { FESTIVAL_PLACES } from '@/lib/festival-places';
import { nepalTownCoords } from '@/lib/nepal-cities';
import { addDays, buildWhatsOn, type EventIn } from '@/lib/whats-on';

// Public, read-only: festivals and events on now or starting soon, with a place where there is one.
//   /api/whats-on            the next 90 days
//   /api/whats-on?days=30    1 to 180 days ahead

const HEADERS = {
  'Cache-Control': 'public, max-age=300, s-maxage=300',
  'Access-Control-Allow-Origin': '*',
};

const DEFAULT_DAYS = 90;
const MAX_DAYS = 180;

export async function GET(request: NextRequest) {
  const asked = Number(new URL(request.url).searchParams.get('days'));
  const days = Number.isInteger(asked) && asked >= 1 ? Math.min(asked, MAX_DAYS) : DEFAULT_DAYS;
  const today = kathmanduDayIso(new Date());

  // Festivals are a table in the code; events need the database. Without it, festivals still answer.
  let events: EventIn[] = [];
  let eventsLoaded = true;
  try {
    events = await getEventsBetween(getDb(getD1Database()), today, addDays(today, days));
  } catch (err) {
    console.error('[api/whats-on] events failed', err);
    eventsLoaded = false;
  }

  const items = buildWhatsOn({ today, days, festivals: FESTIVALS, places: FESTIVAL_PLACES, events, townCoords: nepalTownCoords });
  return NextResponse.json({
    today,
    days,
    eventsLoaded,
    note: 'Dates are Nepal dates. A festival place is a main place to see it, not the only one. An event is pinned at the centre of its town, not at its venue. Festival dates follow the lunar calendar and are checked each year.',
    sources: {
      festivals: 'https://onnepal.com/festivals',
      events: 'https://onnepal.com/events',
      coordinates: 'Festival places: Wikidata (CC0). Towns: placed by OnNepal.',
    },
    items,
  }, { headers: eventsLoaded ? HEADERS : { ...HEADERS, 'Cache-Control': 'public, max-age=30, s-maxage=30' } });
}
