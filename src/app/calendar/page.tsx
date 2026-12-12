import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { JumpForm, MonthView } from '@/components/calendar/month-view';
import { CalendarNote } from '@/components/calendar/sources';
import {
  BS_MONTHS, FIRST_BS_YEAR, LAST_PUBLISHED_BS_YEAR, WEEKDAYS,
  adLabel, adToBs, bsLabel, bsLabelNe, firstParam, kathmanduToday, monthPath, weekdayOf,
} from '@/lib/calendar/bs';

export const metadata: Metadata = {
  title: 'Nepali Calendar: today’s Nepali date and this month (नेपाली पात्रो)',
  description:
    'Today’s date in Nepal’s Bikram Sambat calendar, and this month day by day with Gregorian dates, Saturdays and festivals. Every month from 2000 BS, and a BS to AD date converter.',
  alternates: { canonical: 'https://onnepal.com/calendar' },
};

// Reads the pickers' ?y=&m= and the clock, so it is rendered per request (it is only arithmetic).
export const dynamic = 'force-dynamic';

type Query = Record<'y' | 'm', string | string[] | undefined>;

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Query> }) {
  const q = await searchParams;
  const y = firstParam(q.y);
  const m = firstParam(q.m);
  if (y || m) {
    const year = Number(y);
    const month = Number(m);
    if (Number.isInteger(year) && year >= FIRST_BS_YEAR && year <= LAST_PUBLISHED_BS_YEAR && Number.isInteger(month) && month >= 1 && month <= 12) {
      redirect(monthPath(year, month - 1));
    }
  }

  const today = kathmanduToday(new Date());
  const bs = adToBs(today);
  // A new year whose calendar has not been checked here yet (or a date past the table): say the
  // date, say it is provisional, and offer the months we do publish.
  if (!bs || bs.year > LAST_PUBLISHED_BS_YEAR) {
    return (
      <main>
        <div className="page-hero">
          <div className="t-eyebrow"><span className="dot" /> Nepali calendar · नेपाली पात्रो</div>
          <h1 className="page-hero-title">
            {bs ? <>Today is <em className="t-deva" lang="ne">{bsLabelNe(bs)}.</em></> : <>The Nepali <em>calendar.</em></>}
          </h1>
          <p className="page-hero-sub">
            {bs && <>{bsLabel(bs)}: {WEEKDAYS[weekdayOf(today)].en}, {adLabel(today)}. </>}
            The calendar for this year has not been checked here against the published one yet, so the day can be one
            out and the month is not shown. Earlier months are below.
          </p>
        </div>
        <div className="page-shell pb-24">
          <JumpForm year={LAST_PUBLISHED_BS_YEAR} month={11} />
        </div>
      </main>
    );
  }

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Nepali calendar · नेपाली पात्रो</div>
        <h1 className="page-hero-title">
          Today is <em className="t-deva" lang="ne">{bsLabelNe(bs)}.</em>
        </h1>
        <p className="page-hero-sub">
          {bs.day} {BS_MONTHS[bs.month].en} {bs.year} in Nepal&rsquo;s Bikram Sambat calendar: {WEEKDAYS[weekdayOf(today)].en}, {adLabel(today)}.
          Below is {BS_MONTHS[bs.month].en} day by day.
        </p>
      </div>

      <div className="page-shell pb-24">
        <div className="cal-bar">
          <h2 className="t-display" style={{ fontSize: 30 }}>
            {BS_MONTHS[bs.month].en} {bs.year} <span className="t-deva text-[var(--ink-500)]" lang="ne">{BS_MONTHS[bs.month].ne}</span>
          </h2>
          <JumpForm year={bs.year} month={bs.month} />
        </div>
        <MonthView year={bs.year} month={bs.month} today={today} />

        <div className="flex flex-wrap gap-3 mt-12">
          <Link className="btn btn-primary" href="/date-converter">Convert a date</Link>
          <Link className="btn btn-ghost" href={`/calendar/${bs.year}`}>All of {bs.year}</Link>
          <Link className="btn btn-ghost" href="/holidays">Public holidays</Link>
          <Link className="btn btn-ghost" href="/festivals">Festival dates</Link>
        </div>

        <div className="mt-12"><CalendarNote /></div>
      </div>
    </main>
  );
}
