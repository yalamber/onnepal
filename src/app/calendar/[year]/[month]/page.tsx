import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { JumpForm, MonthView, monthSpanShort } from '@/components/calendar/month-view';
import { CalendarNote } from '@/components/calendar/sources';
import { buildBreadcrumbJsonLd } from '@/lib/breadcrumbs';
import { FESTIVALS } from '@/lib/festivals';
import {
  BS_MONTHS, FIRST_BS_YEAR, LAST_PUBLISHED_BS_YEAR, daysInBsMonth, festivalSpans, kathmanduToday, monthPath, parseMonthSlug, toNpDigits,
} from '@/lib/calendar/bs';

interface Props { params: Promise<{ year: string; month: string }> }

// "Today" is marked on the grid, and a cached copy can be served a day late, so the page is
// rendered per request. It is only arithmetic.
export const dynamic = 'force-dynamic';

/** The year and month an address names, if we publish that month. */
function resolve(yearText: string, monthText: string): { year: number; month: number } | null {
  if (!/^\d{4}$/.test(yearText)) return null;
  const year = Number(yearText);
  const month = parseMonthSlug(monthText);
  if (month == null || year < FIRST_BS_YEAR || year > LAST_PUBLISHED_BS_YEAR) return null;
  return { year, month };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { year: y, month: m } = await params;
  const at = resolve(y, m);
  if (!at) return { title: 'Month not found', robots: { index: false } };
  const name = `${BS_MONTHS[at.month].en} ${at.year}`;
  const span = monthSpanShort(at.year, at.month);
  const festivals = festivalSpans(at.year, at.month, FESTIVALS);
  return {
    title: `${name} Nepali Calendar (${span})`,
    description: `${name} BS (${BS_MONTHS[at.month].ne} ${toNpDigits(at.year)}) day by day: ${daysInBsMonth(at.year, at.month)} days, ${span}, with the Gregorian date of each day${festivals.length ? `, Saturdays, and ${listNames(festivals.map((s) => s.festival.name))}` : ' and Saturdays'}.`,
    alternates: { canonical: `https://onnepal.com${monthPath(at.year, at.month)}` },
  };
}

export default async function CalendarMonthPage({ params }: Props) {
  const { year: y, month: m } = await params;
  const at = resolve(y, m);
  if (!at) notFound();
  // One address per month: /calendar/2083/9 goes to /calendar/2083/poush.
  if (m !== BS_MONTHS[at.month].slug) permanentRedirect(monthPath(at.year, at.month));
  const { year, month } = at;
  const today = kathmanduToday(new Date());

  const breadcrumbs = buildBreadcrumbJsonLd([
    { name: 'Home', url: 'https://onnepal.com' },
    { name: 'Nepali calendar', url: 'https://onnepal.com/calendar' },
    { name: String(year), url: `https://onnepal.com/calendar/${year}` },
    { name: BS_MONTHS[month].en, url: `https://onnepal.com${monthPath(year, month)}` },
  ]);

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }} />
      <div className="page-hero">
        <div className="t-eyebrow">
          <span className="dot" /> <Link href="/calendar">Nepali calendar</Link> · <Link href={`/calendar/${year}`}>{year} BS</Link>
        </div>
        <h1 className="page-hero-title">
          {BS_MONTHS[month].en} <em>{year}.</em>
        </h1>
        <p className="page-hero-sub">
          <span className="t-deva" lang="ne">{BS_MONTHS[month].ne} {toNpDigits(year)}</span>, the {ordinal(month + 1)} month of the
          Bikram Sambat year: {monthSpanShort(year, month)}.
        </p>
      </div>

      <div className="page-shell pb-24">
        <MonthView year={year} month={month} today={today} />

        <div className="flex flex-wrap items-end gap-6 mt-12">
          <JumpForm year={year} month={month} />
          <Link className="btn btn-ghost" href="/calendar">Today</Link>
          <Link className="btn btn-ghost" href="/date-converter">Convert a date</Link>
        </div>

        <div className="mt-12"><CalendarNote /></div>
      </div>
    </main>
  );
}

/** "Dashain", "Dashain and Tihar", "Dashain, Tihar and Chhath". */
function listNames(names: string[]): string {
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function ordinal(n: number): string {
  return ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'][n - 1];
}
