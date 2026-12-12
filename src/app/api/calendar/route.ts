import { NextRequest, NextResponse } from 'next/server';
import {
  BS_MONTHS, FIRST_BS_YEAR, LAST_PUBLISHED_BS_YEAR, LAST_TABLE_BS_YEAR, WEEKDAYS,
  bsToAd, daysInBsMonth, isProvisional, kathmanduToday, monthGrid,
} from '@/lib/calendar/bs';
import { FIRST_AD, LAST_AD, convertAd, convertBsText, dayJson } from '@/lib/calendar/convert';

// Public, read-only: Bikram Sambat dates.
//   /api/calendar                  today in Nepal
//   /api/calendar?ad=2026-12-16    a Gregorian date in BS
//   /api/calendar?bs=2083-09-01    a BS date in the Gregorian calendar
//   /api/calendar?month=2083-09    every day of a BS month

const CORS = { 'Access-Control-Allow-Origin': '*' };
const headers = (maxAge: number) => ({ ...CORS, 'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}` });

const ABOUT = {
  calendar: 'Bikram Sambat (BS), the official calendar of Nepal',
  range: { bs: [`${FIRST_BS_YEAR}-01-01`, `${LAST_TABLE_BS_YEAR}-12-${daysInBsMonth(LAST_TABLE_BS_YEAR, 11)}`], ad: [FIRST_AD, LAST_AD] },
  publishedThrough: LAST_PUBLISHED_BS_YEAR,
  note: `Month lengths are published year by year. Dates after ${LAST_PUBLISHED_BS_YEAR} BS are marked provisional and can move by a day.`,
  license: 'Calendar facts; free to reuse. A link to https://onnepal.com/calendar is appreciated.',
};

function bad(message: string) {
  return NextResponse.json({ error: message, ...ABOUT }, { status: 400, headers: headers(300) });
}

export async function GET(request: NextRequest) {
  const q = new URL(request.url).searchParams;
  const month = q.get('month');
  if (month != null) {
    const m = /^(\d{4})-(\d{1,2})$/.exec(month.trim());
    const year = m ? Number(m[1]) : NaN;
    const index = m ? Number(m[2]) - 1 : NaN;
    const grid = m ? monthGrid(year, index) : null;
    if (!grid) return bad(`Write the month as year-month, like 2083-09, from ${FIRST_BS_YEAR}-01 to ${LAST_TABLE_BS_YEAR}-12.`);
    const days = grid.flat().filter((c) => c != null);
    return NextResponse.json({
      ...ABOUT,
      month: `${year}-${String(index + 1).padStart(2, '0')}`,
      name: BS_MONTHS[index].en,
      nameNe: BS_MONTHS[index].ne,
      days: days.length,
      firstAd: bsToAd(year, index, 1),
      provisional: isProvisional(year),
      dates: days.map((c) => ({ bsDay: c.day, ad: c.ad, weekday: WEEKDAYS[c.weekday].en })),
    }, { headers: headers(86_400) });
  }

  const ad = q.get('ad');
  const bs = q.get('bs');
  if (ad != null && bs != null) return bad('Give either ad or bs, not both.');
  const result = ad != null ? convertAd(ad) : bs != null ? convertBsText(bs) : convertAd(kathmanduToday(new Date()));
  if (!result.ok) return bad(result.error);
  // A fixed date never changes; "today" does.
  return NextResponse.json({ ...ABOUT, ...dayJson(result.value) }, { headers: headers(ad != null || bs != null ? 86_400 : 60) });
}
