import { NextResponse } from 'next/server';
import { FOR_LABEL, HOLIDAYS_SOURCE, HOLIDAYS_YEAR, OBSERVANCES, datedHolidays, undatedHolidays } from '@/lib/holidays';
import { BS_MONTHS, bsToAd } from '@/lib/calendar/bs';

// Public, read-only: Nepal's public holidays for the current Bikram Sambat year, from the Government's notice.
export async function GET() {
  const pad = (n: number) => String(n).padStart(2, '0');
  return NextResponse.json({
    year: HOLIDAYS_YEAR,
    source: HOLIDAYS_SOURCE,
    note: 'The holidays the Government of Nepal set for government offices and public bodies. `for` says who gets the day off; `who` gives it in the notice’s terms where it states them, or names the districts for a holiday that falls on different days by district (`area`). `start` and `end` are Gregorian dates worked out from the Nepali date. `undated` are holidays the notice names without a date. `observances` are marked nationally with offices open and are not holidays. Saturday is the weekly day off. A province can declare up to six more holidays a year, which are not listed.',
    holidays: datedHolidays().map((h) => ({
      id: h.id, name: h.name, nameNe: h.ne,
      bs: `${HOLIDAYS_YEAR}-${pad(h.month + 1)}-${pad(h.day)}`, bsMonth: BS_MONTHS[h.month].en,
      start: h.start, end: h.end, days: h.days ?? 1,
      for: h.for, forLabel: FOR_LABEL[h.for], ...(h.who ? { who: h.who } : {}), ...(h.area ? { area: h.area } : {}), ...(h.note ? { note: h.note } : {}),
      clause: h.clause,
    })),
    undated: undatedHolidays().map((h) => ({ id: h.id, name: h.name, nameNe: h.ne, for: h.for, forLabel: FOR_LABEL[h.for], ...(h.who ? { who: h.who } : {}), clause: h.clause })),
    observances: OBSERVANCES.map((o) => ({ name: o.name, nameNe: o.ne, bs: `${HOLIDAYS_YEAR}-${pad(o.month + 1)}-${pad(o.day)}`, date: bsToAd(HOLIDAYS_YEAR, o.month, o.day) })),
  }, {
    headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400', 'Access-Control-Allow-Origin': '*' },
  });
}
