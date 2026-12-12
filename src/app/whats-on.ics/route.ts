import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getEventsBetween } from '@/lib/db/queries/events';
import { FESTIVALS, kathmanduDayIso } from '@/lib/festivals';
import { FESTIVAL_PLACES } from '@/lib/festival-places';
import { citiesBehindNepal, nepalTownCoords } from '@/lib/nepal-cities';
import { addDays, buildWhatsOn, type EventIn } from '@/lib/whats-on';
import { whatsOnIcs } from '@/lib/whats-on-ics';

// How far ahead the calendar file looks: a subscribed calendar is refreshed by the phone, so it
// can carry more than the page shows.
const DAYS = 180;

/** What's on in Nepal as a calendar file a phone or desktop calendar can import or subscribe to. */
export async function GET() {
  const now = new Date();
  const today = kathmanduDayIso(now);
  let events: EventIn[] = [];
  let loaded = true;
  try {
    events = await getEventsBetween(getDb(getD1Database()), addDays(today, -1), addDays(today, DAYS));
  } catch (err) {
    console.error('[whats-on.ics] events failed', err);
    loaded = false;
  }
  const items = buildWhatsOn({ today, days: DAYS, festivals: FESTIVALS, places: FESTIVAL_PLACES, events, townCoords: nepalTownCoords, behind: new Set(citiesBehindNepal(now)) });
  return new Response(whatsOnIcs(items, now), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="whats-on-nepal.ics"',
      // Without the events, a short life: a calendar must not keep a festivals-only copy for an hour.
      'Cache-Control': `public, max-age=${loaded ? 3600 : 60}`,
    },
  });
}
