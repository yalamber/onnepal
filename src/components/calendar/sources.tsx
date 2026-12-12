import Link from 'next/link';
import { LAST_PUBLISHED_BS_YEAR } from '@/lib/calendar/bs';

// A JSON endpoint, not a page: a plain link, so the browser loads it directly.
const API = '/api/calendar';

/** Where the dates come from and how far they can be trusted; under every calendar page. */
export function CalendarNote() {
  return (
    <p className="cal-note">
      Bikram Sambat (BS, विक्रम संवत्) is Nepal&rsquo;s official calendar. Its months have 29 to 32 days, and each
      year&rsquo;s lengths are set and published before the year begins, so there is no formula. Dates here use a table
      of those lengths: for 2000 to {LAST_PUBLISHED_BS_YEAR} BS it matches two other independently kept tables, and
      every month of {LAST_PUBLISHED_BS_YEAR} was read against the published calendar. Festival days are from
      our <Link href="/festivals">festival calendar</Link> and public holidays from
      the <Link href="/holidays">Government&rsquo;s notice</Link>; both cover the current year only. To convert any date, use
      the <Link href="/date-converter">date converter</Link>; the same data is free as JSON
      at <a href={API}>{API}</a>.
    </p>
  );
}
