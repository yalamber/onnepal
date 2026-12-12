import { dayAfter, esc, fold, ymd } from './festivals-ics';
import { HOLIDAYS_SOURCE, type DatedHoliday } from './holidays';

/**
 * Nepal's public holidays as an iCalendar file: one all-day entry each (a
 * longer holiday is one entry across its days). Who the day is for goes in
 * the description, since a calendar shows every entry to everyone.
 */
export function holidaysIcs(list: readonly DatedHoliday[], year: number, now: Date): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//OnNepal//Public holidays of Nepal//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:Public holidays in Nepal ${year} BS`,
    `X-WR-CALDESC:${esc(`Nepal's public holidays for ${year} BS, from the Government's notice in the Nepal Gazette. From onnepal.com/holidays`)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:P7D',
    'X-PUBLISHED-TTL:P7D',
  ];
  for (const h of list) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:holiday-${h.id}-${year}@onnepal.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(h.start)}`,
      `DTEND;VALUE=DATE:${dayAfter(h.end)}`,
      `SUMMARY:${esc(h.for === 'all' ? h.name : `${h.name}; holiday for some`)}`,
      `DESCRIPTION:${esc(`${h.ne}. ${h.for !== 'all' ? `A holiday for: ${h.who}.` : h.area ? `A public holiday in: ${h.who}.` : 'A public holiday for everyone.'} Source: ${HOLIDAYS_SOURCE.title}.`)}`,
      `URL:https://onnepal.com/holidays#${h.id}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.flatMap(fold).join('\r\n') + '\r\n';
}
