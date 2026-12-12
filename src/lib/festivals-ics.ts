import type { Festival } from './festivals';

/** A text value: escaped, any kind of line break written as \n, and other control characters made spaces. */
export const esc = (s: string) => s
  .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,')
  .replace(/\r\n|\r|\n/g, '\\n')
  // eslint-disable-next-line no-control-regex -- control characters are exactly what must not reach the file
  .replace(/[\u0000-\u001f\u007f]+/g, ' ')
  .trim();
export const ymd = (iso: string) => iso.replace(/-/g, '');

/** The day after an ISO date, as YYYYMMDD (an all-day event's end is exclusive). */
export function dayAfter(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

/** Fold a content line so no physical line exceeds 75 bytes (RFC 5545). */
export function fold(line: string): string[] {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (bytes + n > limit) {
      out.push(out.length === 0 ? cur : ` ${cur}`);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(out.length === 0 ? cur : ` ${cur}`);
  return out;
}

/**
 * Nepal's festivals as an iCalendar file: one all-day event each, which any
 * phone or desktop calendar can import or subscribe to.
 */
export function festivalsIcs(festivals: Festival[], now: Date): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//OnNepal//Festivals of Nepal//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Festivals of Nepal',
    'X-WR-CALDESC:Nepal’s festivals for the current Bikram Sambat year\\, from onnepal.com/festivals',
  ];
  for (const f of festivals) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${f.slug}-${f.date}@onnepal.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(f.date)}`,
      `DTEND;VALUE=DATE:${dayAfter(f.endDate ?? f.date)}`,
      `SUMMARY:${esc(f.name)} (${esc(f.nepaliName)})`,
      `DESCRIPTION:${esc(f.blurb)}`,
      `URL:https://onnepal.com/festival/${f.slug}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.flatMap(fold).join('\r\n') + '\r\n';
}
