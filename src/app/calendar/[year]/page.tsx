import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { YearView } from '@/components/calendar/month-view';
import { CalendarNote } from '@/components/calendar/sources';
import { buildBreadcrumbJsonLd } from '@/lib/breadcrumbs';
import { FESTIVALS } from '@/lib/festivals';
import {
  BS_MONTHS, FIRST_BS_YEAR, LAST_PUBLISHED_BS_YEAR, adLabel, adToBs, bsToAd, daysInBsMonth, kathmanduToday, monthPath, toNpDigits,
} from '@/lib/calendar/bs';

interface Props { params: Promise<{ year: string }> }

// Today is marked, and a cached copy can be served a day late: rendered per request.
export const dynamic = 'force-dynamic';

function resolve(text: string): number | null {
  if (!/^\d{4}$/.test(text)) return null;
  const year = Number(text);
  return year >= FIRST_BS_YEAR && year <= LAST_PUBLISHED_BS_YEAR ? year : null;
}

const firstDay = (year: number) => bsToAd(year, 0, 1)!;
const lastDay = (year: number) => bsToAd(year, 11, daysInBsMonth(year, 11)!)!;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const year = resolve((await params).year);
  if (!year) return { title: 'Year not found', robots: { index: false } };
  const ad = `${firstDay(year).slice(0, 4)}–${lastDay(year).slice(0, 4)}`;
  return {
    title: `Nepali Calendar ${year} BS (${ad}): all twelve months`,
    description: `The Bikram Sambat year ${year} (${toNpDigits(year)}) month by month, from ${adLabel(firstDay(year))} to ${adLabel(lastDay(year))}, with the Gregorian date of every day.`,
    alternates: { canonical: `https://onnepal.com/calendar/${year}` },
  };
}

export default async function CalendarYearPage({ params }: Props) {
  const year = resolve((await params).year);
  if (!year) notFound();
  const today = kathmanduToday(new Date());
  const days = BS_MONTHS.reduce((n, _, m) => n + daysInBsMonth(year, m)!, 0);
  const festivals = FESTIVALS.filter((f) => adToBs(f.date)?.year === year);

  const breadcrumbs = buildBreadcrumbJsonLd([
    { name: 'Home', url: 'https://onnepal.com' },
    { name: 'Nepali calendar', url: 'https://onnepal.com/calendar' },
    { name: String(year), url: `https://onnepal.com/calendar/${year}` },
  ]);

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }} />
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/calendar">Nepali calendar</Link></div>
        <h1 className="page-hero-title">
          The year <em>{year}.</em>
        </h1>
        <p className="page-hero-sub">
          <span className="t-deva" lang="ne">वि.सं. {toNpDigits(year)}</span> runs from {adLabel(firstDay(year))} to {adLabel(lastDay(year))}: {days} days.
          Choose a month for the full page.
        </p>
      </div>

      <div className="page-shell pb-24">
        <nav className="cal-bar" aria-label="Years">
          <span />
          <span className="cal-bar-nav">
            {year > FIRST_BS_YEAR && <Link className="btn btn-ghost" rel="prev" href={`/calendar/${year - 1}`}>← {year - 1}</Link>}
            {year < LAST_PUBLISHED_BS_YEAR && <Link className="btn btn-ghost" rel="next" href={`/calendar/${year + 1}`}>{year + 1} →</Link>}
          </span>
        </nav>
        <YearView year={year} today={today} />

        {festivals.length > 0 && (
          <section className="mt-12">
            <h2 className="t-eyebrow mb-4">Festivals in {year}</h2>
            <ul className="cal-list">
              {festivals.map((f) => {
                const bs = adToBs(f.date)!;
                return (
                  <li key={f.slug}>
                    <span className="cal-list-date">
                      <Link href={`${monthPath(bs.year, bs.month)}#d${bs.day}`}>{bs.day} {BS_MONTHS[bs.month].en}</Link> · {adLabel(f.date)}
                    </span>
                    <Link href={`/festival/${f.slug}`}>{f.name}</Link>
                    <span className="t-deva text-[var(--ink-500)]" lang="ne">{f.nepaliName}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <div className="mt-12"><CalendarNote /></div>
      </div>
    </main>
  );
}
