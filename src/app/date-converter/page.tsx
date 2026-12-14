import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarNote } from '@/components/calendar/sources';
import { FESTIVALS } from '@/lib/festivals';
import { ToolsFrame } from '@/components/tools/tools-frame';
import {
  BS_MONTHS, FIRST_BS_YEAR, LAST_PUBLISHED_BS_YEAR, LAST_TABLE_BS_YEAR, WEEKDAYS,
  adLabel, adToBs, bsLabel, bsLabelNe, firstParam, kathmanduToday, monthPath,
} from '@/lib/calendar/bs';
import { FIRST_AD, LAST_AD, convertAd, convertBs, convertBsText, fromToday, type ConversionResult } from '@/lib/calendar/convert';
import { ageOn, ageWords, readAsOf, readBirth } from '@/lib/calendar/age';
import '@/components/calendar/calendar.css';

export const metadata: Metadata = {
  title: 'Nepali Date Converter: BS to AD, AD to BS, and Age (मिति परिवर्तन)',
  description:
    'Convert a date between Nepal’s Bikram Sambat calendar (BS) and the Gregorian calendar (AD), either way, for any day from 2000 to 2090 BS (1943 to 2034 AD). Free, with the weekday and any festival on that day. Also works out an age from a date of birth, by the Nepali calendar and the English one.',
  // One address for search engines, whatever date is in the query.
  alternates: { canonical: 'https://onnepal.com/date-converter' },
};

export const dynamic = 'force-dynamic';

type Query = { ad?: string; bs?: string; y?: string; m?: string; d?: string; born?: string; bornad?: string; by?: string; bm?: string; bd?: string; on?: string; onad?: string };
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
  const q: Query = {
    ad: firstParam(raw.ad), bs: firstParam(raw.bs), y: firstParam(raw.y), m: firstParam(raw.m), d: firstParam(raw.d),
    born: firstParam(raw.born), bornad: firstParam(raw.bornad), by: firstParam(raw.by), bm: firstParam(raw.bm), bd: firstParam(raw.bd),
    on: firstParam(raw.on), onad: firstParam(raw.onad),
  };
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
  // A date of birth asks for an age, in place of a conversion.
  const birth = readBirth(q);
  // The age today, or on the day a form asks about.
  const asOf = readAsOf({ on: q.on, onad: q.onad }, today);
  const age = birth?.ok && asOf.ok ? ageOn(birth.ad, asOf.ad) : null;
  const onToday = asOf.ok && asOf.isToday;
  const ageError = birth && !birth.ok ? birth.error
    : !asOf.ok ? asOf.error
    : age && !age.ok ? (onToday ? age.error : 'The date of birth is after the day asked about.')
    : null;
  const bornBs = age?.ok ? age.value.born.bs : null;
  const festivals = value ? FESTIVALS.filter((f) => f.date <= value.ad && value.ad <= (f.endDate ?? f.date)) : [];
  const years = Array.from({ length: LAST_TABLE_BS_YEAR - FIRST_BS_YEAR + 1 }, (_, i) => FIRST_BS_YEAR + i);

  return (
    <main>
      <ToolsFrame path="/date-converter">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Date converter · मिति परिवर्तन</div>
        <h1 className="page-hero-title">Date converter: BS to AD and back</h1>
        <p className="page-hero-sub">
          Convert a date between Nepal&rsquo;s Bikram Sambat calendar and the Gregorian one, for any day from 2000 to
          2090 BS (1943 to 2034 AD): for forms, citizenship and passport papers, birthdays and anniversaries.
        </p>
      </div>

      <div className="page-shell pb-24">
        <section aria-live="polite" className="mb-10">
          {birth ? (
            age?.ok ? (
              <div className="conv-result" id="age">
                <p className="t-eyebrow mb-3">{onToday ? 'Age today' : `Age on ${bsLabel(age.value.on.bs)} BS (${adLabel(age.value.on.ad)})`}</p>
                <p className="conv-big t-display">{ageWords(age.value.bs)}</p>
                <p className="conv-sub">by the Nepali calendar; by the English calendar, {ageWords(age.value.ad)}.</p>
                <p className="conv-meta">
                  Born on a {WEEKDAYS[age.value.born.weekday].en}, {bsLabel(age.value.born.bs)} BS ({adLabel(age.value.born.ad)} AD): {age.value.totalDays.toLocaleString('en-US')} {onToday ? 'days ago' : 'days before that day'}.
                </p>
                {onToday && age.value.nextBirthday && (
                  <p className="conv-meta">
                    {age.value.nextBirthday.inDays === 0 ? 'Today is the birthday by the Nepali calendar: ' : 'Next birthday by the Nepali calendar: '}
                    {bsLabel(age.value.nextBirthday.bs)} BS, which is {adLabel(age.value.nextBirthday.ad)}
                    {age.value.nextBirthday.inDays === 0 ? '.' : ` (${fromToday(today, age.value.nextBirthday.ad)}).`}
                    {age.value.nextBirthday.provisional ? ` The calendar for ${age.value.nextBirthday.bs.year} BS is not published yet, so that day can move by one.` : ''}
                  </p>
                )}
                <p className="conv-meta">
                  The two calendars&rsquo; months are different lengths, so the two ages can differ by a few days. A form that asks for age by Nepali date wants the first.
                </p>
              </div>
            ) : (
              <p className="conv-error" role="alert">{ageError}</p>
            )
          ) : value ? (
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

        <section className="conv-card mt-6" id="age-form">
          <h2>Age from a date of birth (उमेर)</h2>
          <div className="flex flex-wrap gap-x-10 gap-y-5">
            <form className="cal-form" method="get" action="/date-converter">
              <label className="cal-field">
                Born: year (BS)
                <select name="by" defaultValue={bornBs?.year ?? pick(q.by, FIRST_BS_YEAR, LAST_TABLE_BS_YEAR) ?? 2050}>
                  {years.filter((y) => y <= todayBs.year).map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </label>
              <label className="cal-field">
                Month
                <select name="bm" defaultValue={(bornBs?.month ?? (pick(q.bm, 1, 12) ?? 1) - 1) + 1}>
                  {BS_MONTHS.map((m, i) => <option key={m.slug} value={i + 1}>{m.en} ({m.ne})</option>)}
                </select>
              </label>
              <label className="cal-field">
                Day
                <select name="bd" defaultValue={bornBs?.day ?? pick(q.bd, 1, 32) ?? 1}>
                  {Array.from({ length: 32 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                </select>
              </label>
              <label className="cal-field">
                As of (BS, optional)
                <input type="text" name="on" inputMode="numeric" placeholder="2083-01-01" defaultValue={(q.on ?? '').slice(0, 12)} style={{ width: '8.5em' }} />
              </label>
              <button type="submit" className="btn btn-primary">Work out age</button>
            </form>
            <form className="cal-form" method="get" action="/date-converter">
              <label className="cal-field">
                Or born on (AD)
                <input type="date" name="bornad" defaultValue={age?.ok ? age.value.born.ad : ''} min={FIRST_AD} max={today} required />
              </label>
              <label className="cal-field">
                As of (optional)
                <input type="date" name="onad" defaultValue={q.onad && !onToday && age?.ok ? age.value.on.ad : ''} min={FIRST_AD} max={LAST_AD} />
              </label>
              <button type="submit" className="btn btn-primary">Work out age</button>
            </form>
          </div>
          <p className="conv-meta">
            For anyone born from {FIRST_BS_YEAR} BS ({adLabel(FIRST_AD)}) on: the calendar&rsquo;s table starts there. Leave &ldquo;as of&rdquo; empty for the age today, or give the day a form asks about, such as 1 Baisakh (2083-01-01).
          </p>
        </section>

        <section className="mt-12 space-y-4">
          <h2 className="t-eyebrow">How it works</h2>
          <p className="cal-note">
            The Nepali year starts in mid-April, so a BS year is 56 years and about eight and a half months ahead of the
            Gregorian one: 2083 BS began on {adLabel('2026-04-14')}. You can link straight to a result,
            like <Link href="/date-converter?bs=2083-09-01">/date-converter?bs=2083-09-01</Link> or <Link href="/date-converter?ad=2015-04-25">?ad=2015-04-25</Link>,
            and to an age: <Link href="/date-converter?born=2050-05-15">?born=2050-05-15</Link> (a BS date of birth) or <Link href="/date-converter?bornad=1993-08-30">?bornad=1993-08-30</Link>. Add <Link href="/date-converter?born=2050-05-15&on=2083-01-01">&amp;on=2083-01-01</Link> for the age on a day other than today.
            An age counts whole years and months from the date of birth and then the days left over; a birthday on a day its month
            does not have that year (32 Asar, when Asar has 31 days) is kept on the month&rsquo;s last day.
          </p>
          <CalendarNote />
        </section>
      </div>
    </ToolsFrame>
    </main>
  );
}
