import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarNote } from '@/components/calendar/sources';
import { FESTIVALS } from '@/lib/festivals';
import {
  BS_MONTHS, FIRST_BS_YEAR, LAST_PUBLISHED_BS_YEAR, LAST_TABLE_BS_YEAR, WEEKDAYS,
  adLabel, adToBs, bsLabel, bsLabelNe, firstParam, kathmanduToday, monthPath,
} from '@/lib/calendar/bs';
import { FIRST_AD, LAST_AD, convertAd, convertBs, convertBsText, fromToday, type ConversionResult } from '@/lib/calendar/convert';
import '@/components/calendar/calendar.css';

export const metadata: Metadata = {
  title: 'Nepali Date Converter: BS to AD and AD to BS (मिति परिवर्तन)',
  description:
    'Convert a date between Nepal’s Bikram Sambat calendar (BS) and the Gregorian calendar (AD), either way, for any day from 2000 to 2090 BS (1943 to 2034 AD). Free, with the weekday and any festival on that day.',
  // One address for search engines, whatever date is in the query.
  alternates: { canonical: 'https://onnepal.com/date-converter' },
};

export const dynamic = 'force-dynamic';

type Query = { ad?: string; bs?: string; y?: string; m?: string; d?: string };
type RawQuery = Record<keyof Query, string | string[] | undefined>;

function readQuery(q: Query, today: string): ConversionResult {
  if (q.ad) return convertAd(q.ad);
  if (q.bs) return convertBsText(q.bs);
  if (q.y || q.m || q.d) return convertBs(Number(q.y), Number(q.m) - 1, Number(q.d));
  return convertAd(today);
}

/** A whole number in a range from a form field, or null. */
function pick(text: string | undefined, min: number, max: number): number | null {
  const n = Number(text);
  return text && Number.isInteger(n) && n >= min && n <= max ? n : null;
}

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Nepali Date Converter',
  url: 'https://onnepal.com/date-converter',
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'Any',
  description: 'Converts dates between the Bikram Sambat (BS) and Gregorian (AD) calendars.',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'NPR' },
};

export default async function DateConverterPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const raw = await searchParams;
  // A repeated parameter arrives as a list: take the first.
  const q: Query = { ad: firstParam(raw.ad), bs: firstParam(raw.bs), y: firstParam(raw.y), m: firstParam(raw.m), d: firstParam(raw.d) };
  const today = kathmanduToday(new Date());
  const asked = Boolean(q.ad || q.bs || q.y || q.m || q.d);
  const result = readQuery(q, today);
  const value = result.ok ? result.value : null;
  // What the forms start on: the date just converted, or today.
  const todayBs = adToBs(today) ?? { year: LAST_PUBLISHED_BS_YEAR, month: 0, day: 1 };
  const shown = value ?? {
    ad: today,
    // After a date that does not exist ("30 Mangsir"), keep what the reader chose.
    bs: {
      year: pick(q.y, FIRST_BS_YEAR, LAST_TABLE_BS_YEAR) ?? todayBs.year,
      month: (pick(q.m, 1, 12) ?? todayBs.month + 1) - 1,
      day: pick(q.d, 1, 32) ?? todayBs.day,
    },
  };
  const festivals = value ? FESTIVALS.filter((f) => f.date <= value.ad && value.ad <= (f.endDate ?? f.date)) : [];
  const years = Array.from({ length: LAST_TABLE_BS_YEAR - FIRST_BS_YEAR + 1 }, (_, i) => FIRST_BS_YEAR + i);

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Date converter · मिति परिवर्तन</div>
        <h1 className="page-hero-title">BS to AD, <em>and back.</em></h1>
        <p className="page-hero-sub">
          Convert a date between Nepal&rsquo;s Bikram Sambat calendar and the Gregorian one, for any day from 2000 to
          2090 BS (1943 to 2034 AD): for forms, citizenship and passport papers, birthdays and anniversaries.
        </p>
      </div>

      <div className="page-shell pb-24">
        <section aria-live="polite" className="mb-10">
          {value ? (
            <div className="conv-result">
              <p className="t-eyebrow mb-3">{asked ? 'Result' : 'Today in Nepal'}</p>
              {result.from === 'ad' ? (
                <>
                  <p className="conv-big t-display">{bsLabel(value.bs)} <span className="text-[var(--ink-500)]">BS</span></p>
                  <p className="conv-sub"><span className="t-deva" lang="ne">{bsLabelNe(value.bs)}</span> · {WEEKDAYS[value.weekday].en} <span className="t-deva" lang="ne">{WEEKDAYS[value.weekday].ne}</span></p>
                  <p className="conv-meta">is {adLabel(value.ad)} AD ({fromToday(today, value.ad)}).</p>
                </>
              ) : (
                <>
                  <p className="conv-big t-display">{adLabel(value.ad)} <span className="text-[var(--ink-500)]">AD</span></p>
                  <p className="conv-sub">{WEEKDAYS[value.weekday].en} <span className="t-deva" lang="ne">{WEEKDAYS[value.weekday].ne}</span> · {fromToday(today, value.ad)}</p>
                  <p className="conv-meta">is {bsLabel(value.bs)} BS, <span className="t-deva" lang="ne">{bsLabelNe(value.bs)}</span>.</p>
                </>
              )}
              {festivals.length > 0 && (
                <p className="conv-meta">
                  That day is{' '}
                  {festivals.map((f, i) => (
                    <span key={f.slug}>
                      {i > 0 && (i === festivals.length - 1 ? ' and ' : ', ')}
                      <Link href={`/festival/${f.slug}`}>{f.name}</Link>
                    </span>
                  ))}.
                </p>
              )}
              {value.provisional ? (
                <p className="conv-warn">
                  The official calendar for {value.bs.year} BS is not published yet. Month lengths are fixed only when it
                  is, so this date can turn out a day earlier or later. Check again once that year&rsquo;s calendar is out.
                </p>
              ) : (
                <p className="conv-meta">
                  <Link href={`${monthPath(value.bs.year, value.bs.month)}#d${value.bs.day}`}>See {BS_MONTHS[value.bs.month].en} {value.bs.year} in the calendar</Link>
                </p>
              )}
            </div>
          ) : (
            <p className="conv-error" role="alert">{result.ok ? '' : result.error}</p>
          )}
        </section>

        <div className="conv">
          <section className="conv-card">
            <h2>Nepali date (BS) to English date (AD)</h2>
            <form className="cal-form" method="get" action="/date-converter">
              <label className="cal-field">
                Year
                <select name="y" defaultValue={shown.bs.year}>
                  {years.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </label>
              <label className="cal-field">
                Month
                <select name="m" defaultValue={shown.bs.month + 1}>
                  {BS_MONTHS.map((m, i) => <option key={m.slug} value={i + 1}>{m.en} ({m.ne})</option>)}
                </select>
              </label>
              <label className="cal-field">
                Day
                <select name="d" defaultValue={shown.bs.day}>
                  {Array.from({ length: 32 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                </select>
              </label>
              <button type="submit" className="btn btn-primary">Convert to AD</button>
            </form>
          </section>

          <section className="conv-card">
            <h2>English date (AD) to Nepali date (BS)</h2>
            <form className="cal-form" method="get" action="/date-converter">
              <label className="cal-field">
                Date
                <input type="date" name="ad" defaultValue={shown.ad} min={FIRST_AD} max={LAST_AD} required />
              </label>
              <button type="submit" className="btn btn-primary">Convert to BS</button>
            </form>
          </section>
        </div>

        <section className="mt-12 space-y-4">
          <h2 className="t-eyebrow">How it works</h2>
          <p className="cal-note">
            The Nepali year starts in mid-April, so a BS year is 56 years and about eight and a half months ahead of the
            Gregorian one: 2083 BS began on {adLabel('2026-04-14')}. You can link straight to a result,
            like <Link href="/date-converter?bs=2083-09-01">/date-converter?bs=2083-09-01</Link> or <Link href="/date-converter?ad=2015-04-25">?ad=2015-04-25</Link>.
          </p>
          <CalendarNote />
        </section>
      </div>
    </main>
  );
}
