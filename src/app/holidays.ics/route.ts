import { HOLIDAYS_YEAR, datedHolidays } from '@/lib/holidays';
import { holidaysIcs } from '@/lib/holidays-ics';

/** Nepal's public holidays as a calendar file a phone or desktop calendar can import or subscribe to. */
export async function GET() {
  return new Response(holidaysIcs(datedHolidays(), HOLIDAYS_YEAR, new Date()), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="nepal-public-holidays-${HOLIDAYS_YEAR}.ics"`,
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
