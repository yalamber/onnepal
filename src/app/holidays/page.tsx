import type { Metadata } from 'next';
import Link from 'next/link';
import {
  HOLIDAYS_SOURCE, HOLIDAYS_YEAR, OBSERVANCES, datedHolidays, nextHoliday, undatedHolidays, type DatedHoliday,
} from '@/lib/holidays';
import { BS_MONTHS, WEEKDAYS, adLabel, bsToAd, daysInBsMonth, kathmanduToday, monthPath, toNpDigits, weekdayOf } from '@/lib/calendar/bs';
import { fromToday } from '@/lib/calendar/convert';
import '@/components/holidays/holidays.css';

const FIRST = bsToAd(HOLIDAYS_YEAR, 0, 1)!;
const LAST = bsToAd(HOLIDAYS_YEAR, 11, daysInBsMonth(HOLIDAYS_YEAR, 11)!)!;
const AD_YEARS = `${FIRST.slice(0, 4)}–${LAST.slice(0, 4)}`;
const URL = 'https://onnepal.com/holidays';
const TITLE = `Public Holidays in Nepal ${HOLIDAYS_YEAR} BS (${AD_YEARS}): the Government's list`;
const DESCRIPTION = `Every public holiday in Nepal for ${HOLIDAYS_YEAR} BS (${adLabel(FIRST)} to ${adLabel(LAST)}), with Nepali and English dates and who each is for, from the notice in the Nepal Gazette. With a calendar file.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: URL, types: { 'text/calendar': '/holidays.ics' } },
  openGraph: { title: TITLE, description: DESCRIPTION, url: URL, siteName: 'OnNepal', type: 'website' },
};

// "Next" and what has passed turn at midnight in Nepal: rendered per request (it is only a table).
export const dynamic = 'force-dynamic';

// Files and a JSON endpoint, not pages: plain links.
const ICS = '/holidays.ics';
const WEBCAL = 'webcal://onnepal.com/holidays.ics';
const API = '/api/holidays';

const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function span(h: DatedHoliday): string {
  return h.start === h.end ? shortDate(h.start) : `${shortDate(h.start).replace(/ \d{4}$/, '')} to ${shortDate(h.end)}`;
}

function Rows({ list, today, who }: { list: DatedHoliday[]; today: string; who: boolean }) {
  return (
    <table className="hol-table">
      <thead>
        <tr>
          <th scope="col">Date</th>
          <th scope="col">Nepali date</th>
          <th scope="col">Holiday</th>
          {who && <th scope="col">Who it is for</th>}
        </tr>
      </thead>
      <tbody>
        {list.map((h) => (
          <tr key={h.id} id={h.id} className={h.end < today ? 'hol-past' : undefined}>
            <td className="hol-date">
              <time dateTime={h.start}>{span(h)}</time>
              <span className="hol-day">{WEEKDAYS[weekdayOf(h.start)].en}{h.days ? ` · ${h.days} days` : ''}</span>
            </td>
            <td className="hol-bs">
              <Link href={`${monthPath(HOLIDAYS_YEAR, h.month)}#d${h.day}`}>{h.day} {BS_MONTHS[h.month].en}</Link>
            </td>
            <td>
              <span className="hol-name">{h.name}</span>
              <span className="hol-ne t-deva" lang="ne">{h.ne}</span>
              {h.note && <span className="hol-note">{h.note}</span>}
            </td>
            {who && <td className="hol-who">{h.who}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function HolidaysPage() {
  const today = kathmanduToday(new Date());
  const dated = datedHolidays();
  const forAll = dated.filter((h) => h.for === 'all');
  const forSome = dated.filter((h) => h.for !== 'all');
  const undated = undatedHolidays();
  const next = nextHoliday(today);
  // Two holidays can share a day (1 May): count days off, not rows.
  const daysOff = new Set(forAll.flatMap((h) => Array.from({ length: h.days ?? 1 }, (_, i) => `${h.start}+${i}`))).size;

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Public holidays · <span className="t-deva" lang="ne">सार्वजनिक बिदा {toNpDigits(HOLIDAYS_YEAR)}</span></div>
        <h1 className="page-hero-title">Public holidays, <em>{HOLIDAYS_YEAR}.</em></h1>
        <p className="page-hero-sub">
          The days off the Government of Nepal has set for {HOLIDAYS_YEAR} BS, {adLabel(FIRST)} to {adLabel(LAST)}: {daysOff} dated
          days for everyone, more for some, and every Saturday.
        </p>
        {next ? (
          <p className="hol-next">
            Next for everyone: <strong>{next.name}</strong>, <time dateTime={next.start}>{span(next)}</time>{' '}
            ({next.start <= today ? 'on now' : fromToday(today, next.start)}).
          </p>
        ) : (
          <p className="hol-next">
            No holiday for everyone is left on this year&rsquo;s dated list. The notice for the new year comes out in Falgun.
          </p>
        )}
        <div className="flex flex-wrap gap-3 mt-6">
          <a className="btn btn-primary" href={WEBCAL}>Add them to your calendar</a>
          <a className="btn btn-ghost" href={ICS}>Download the calendar file</a>
          <Link className="btn btn-ghost" href="/calendar">Nepali calendar</Link>
        </div>
      </div>

      <div className="page-shell pb-24">
        <section className="hol-group" style={{ marginTop: 0 }} aria-labelledby="hol-all">
          <h2 id="hol-all" className="t-eyebrow">For everyone · {forAll.length}</h2>
          <Rows list={forAll} today={today} who={false} />
        </section>

        <section className="hol-group" aria-labelledby="hol-some">
          <h2 id="hol-some" className="t-eyebrow">For some · {forSome.length}</h2>
          <p className="hol-note" style={{ marginTop: 8 }}>A day off for the people or places named, not for everyone.</p>
          <Rows list={forSome} today={today} who />
        </section>

        <section className="hol-group" aria-labelledby="hol-undated">
          <h2 id="hol-undated" className="t-eyebrow">No date in the notice · {undated.length}</h2>
          <p className="hol-note" style={{ marginTop: 8 }}>
            The notice names these without a date: each is a holiday on the day it falls, which is settled nearer the time.
          </p>
          <ul className="hol-list">
            {undated.map((h) => (
              <li key={h.id} id={h.id}>
                <span className="hol-name">{h.name}</span>{' '}
                <span className="t-deva text-[var(--ink-500)]" lang="ne">{h.ne}</span>
                <span className="hol-note">For {h.for === 'all' ? 'everyone' : h.who}.</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="hol-group" aria-labelledby="hol-open">
          <h2 id="hol-open" className="t-eyebrow">Marked, with offices open · {OBSERVANCES.length}</h2>
          <ul className="hol-list">
            {OBSERVANCES.map((o) => {
              const ad = bsToAd(HOLIDAYS_YEAR, o.month, o.day)!;
              return (
                <li key={o.name}>
                  <span className="hol-name">{o.name}</span>{' '}
                  <span className="t-deva text-[var(--ink-500)]" lang="ne">{o.ne}</span>
                  <span className="hol-note">{o.day} {BS_MONTHS[o.month].en} · {WEEKDAYS[weekdayOf(ad)].en}, {shortDate(ad)}. Not a holiday.</span>
                </li>
              );
            })}
          </ul>
        </section>

        <p className="hol-source">
          Source: <a href={HOLIDAYS_SOURCE.url}>{HOLIDAYS_SOURCE.title}</a>{' '}
          (<span className="t-deva" lang="ne">{HOLIDAYS_SOURCE.titleNe}</span>), read on {adLabel(HOLIDAYS_SOURCE.read)}. It
          sets the holidays for government offices and public bodies; a private employer&rsquo;s days off can differ, and
          a holiday can be added or moved by a later notice. A province can declare up to six more of its own in a year,
          which are not listed here. Nepali missions abroad arrange their own, up to 18 days, taking the host
          country&rsquo;s holidays into account. English dates are worked out from the Nepali ones with
          the <Link href="/calendar">calendar</Link>; every weekday the notice prints was checked against it. English
          names are OnNepal&rsquo;s. The list is free as JSON at <a href={API}>{API}</a>.
        </p>
      </div>
    </main>
  );
}
