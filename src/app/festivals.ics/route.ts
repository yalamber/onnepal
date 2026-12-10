import { FESTIVALS } from '@/lib/festivals';
import { festivalsIcs } from '@/lib/festivals-ics';

export const revalidate = 86400;

/** Nepal's festivals as a calendar file any phone or desktop calendar can import or subscribe to. */
export async function GET() {
  return new Response(festivalsIcs(FESTIVALS, new Date()), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="nepal-festivals.ics"',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
