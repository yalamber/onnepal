import { dayAfter, esc, fold, ymd } from './festivals-ics';
import type { WhatsOnEntry } from './whats-on';

/**
 * What's on in Nepal as an iCalendar file: festivals and events, one all-day
 * entry each, for a phone or desktop calendar to import or subscribe to.
 *
 * A festival keeps the id it has in /festivals.ics, so importing both files
 * into one calendar does not double it (two subscriptions stay two
 * calendars). An event's times are free text, so it is an all-day
 * entry too. A position (GEO) is given only for a festival's own place: an
 * event's pin is its town's centre, which is not where it is held.
 */
export function whatsOnIcs(entries: readonly WhatsOnEntry[], now: Date): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//OnNepal//Whats on in Nepal//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:What’s on in Nepal',
    'X-WR-CALDESC:Festivals and events in Nepal\\, and events for Nepalis abroad\\, from onnepal.com/whats-on',
    // Ask subscribed calendars to look again twice a day.
    'REFRESH-INTERVAL;VALUE=DURATION:PT12H',
    'X-PUBLISHED-TTL:PT12H',
  ];
  for (const e of entries) {
    const site = e.places.find((p) => p.pin === 'site');
    const where = e.kind === 'festival'
      ? e.places.map((p) => p.name).join('; ')
      : [e.venue, e.city].filter(Boolean).join(', ');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.kind === 'festival' ? `${e.id}-${e.start}` : `event-${e.id}`}@onnepal.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(e.start)}`,
      `DTEND;VALUE=DATE:${dayAfter(e.end)}`,
      `SUMMARY:${esc(e.title)}${e.nepaliTitle ? ` (${esc(e.nepaliTitle)})` : ''}`,
      ...(where ? [`LOCATION:${esc(where)}`] : []),
      ...(site ? [`GEO:${site.lat};${site.lon}`] : []),
      `URL:https://onnepal.com${e.href}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.flatMap(fold).join('\r\n') + '\r\n';
}
