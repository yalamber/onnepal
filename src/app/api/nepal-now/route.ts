import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNumbersFresh } from '@/lib/db/queries/daily';
import { bsToday } from '@/lib/bs-date';
import { getFestivalHint, countdownLabel, kathmanduDayIso } from '@/lib/festivals';
import { KATHMANDU, sunMoonToday } from '@/lib/sun-moon';

// "Nepal now" — the numbers strip: NRB forex, gold/silver, Kathmandu AQI +
// temperature, today's Bikram Sambat date, and the festival countdown.
// Serves the cached snapshot; refreshes inline when stale (>1h).

export async function GET() {
  try {
    const now = new Date();
    const db = getDb(getD1Database());
    const snap = await getNumbersFresh(db, now);
    const festival = getFestivalHint(now);
    const sky = sunMoonToday(kathmanduDayIso(now), KATHMANDU.lat, KATHMANDU.lon);

    return NextResponse.json(
      {
        bsDate: bsToday(now),
        adDate: now.toISOString().slice(0, 10),
        festival: festival
          ? {
              slug: festival.festival.slug,
              name: festival.festival.name,
              nepaliName: festival.festival.nepaliName,
              emoji: festival.festival.emoji,
              date: festival.festival.date,
              daysUntil: festival.daysUntil,
              isOngoing: festival.isOngoing,
              label: countdownLabel(festival),
            }
          : null,
        // Worked out for Kathmandu (level horizon), not fetched: sunrise and sunset as instants, the moon by Nepal's day.
        sky: {
          place: 'Kathmandu', sunrise: sky.sun.sunrise == null ? null : new Date(sky.sun.sunrise).toISOString(), sunset: sky.sun.sunset == null ? null : new Date(sky.sun.sunset).toISOString(),
          daylightMinutes: sky.sun.daylightMinutes, moon: sky.moon.name, moonLitPercent: sky.moon.litPercent,
          next: { phase: sky.moon.next.phase, at: new Date(sky.moon.next.at).toISOString() },
        },
        numbers: snap?.numbers ?? null,
        numbersFetchedAt: snap?.fetchedAt ?? null,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=600, s-maxage=600',
          'Access-Control-Allow-Origin': '*',
        },
      },
    );
  } catch (err) {
    console.error('[api/nepal-now] failed', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
