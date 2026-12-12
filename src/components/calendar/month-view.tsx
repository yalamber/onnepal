import Link from 'next/link';
import { FESTIVALS } from '@/lib/festivals';
import { HOLIDAYS_YEAR, datedHolidays, holidaysByDay } from '@/lib/holidays';
import {
  BS_MONTHS, FIRST_BS_YEAR, LAST_PUBLISHED_BS_YEAR, WEEKDAYS,
  adLabel, adToBs, bsLabel, bsToAd, daysInBsMonth, festivalSpans, monthFestivals, monthGrid, monthPath, neighbours, toNpDigits,
} from '@/lib/calendar/bs';
import './calendar.css';

const AD_MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "16 December 2026 to 14 January 2027" for a BS month. */
export function monthSpan(year: number, month: number): string {
  const first = bsToAd(year, month, 1)!;
  const last = bsToAd(year, month, daysInBsMonth(year, month)!)!;
  return `${adLabel(first)} to ${adLabel(last)}`;
}

/** The Gregorian months a BS month touches: "December 2026 – January 2027". */
export function monthSpanShort(year: number, month: number): string {
  const f = new Date(`${bsToAd(year, month, 1)}T00:00:00Z`);
  const l = new Date(`${bsToAd(year, month, daysInBsMonth(year, month)!)}T00:00:00Z`);
  const name = (d: Date) => d.toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
  return f.getUTCFullYear() === l.getUTCFullYear()
    ? `${name(f)} – ${name(l)} ${l.getUTCFullYear()}`
    : `${name(f)} ${f.getUTCFullYear()} – ${name(l)} ${l.getUTCFullYear()}`;
}

/** "8 November 2026" or "8 to 11 November 2026" / "30 October to 2 November 2026". */
function adRange(from: string, to: string): string {
  if (from === to) return adLabel(from);
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  if (fy === ty && fm === tm) return `${fd} to ${adLabel(to)}`;
  if (fy === ty) return `${adLabel(from).replace(` ${fy}`, '')} to ${adLabel(to)}`;
  return `${adLabel(from)} to ${adLabel(to)}`;
}

/** Year and month pickers that go to a month's page. Works without scripts: an ordinary GET form. */
export function JumpForm({ year, month }: { year: number; month: number }) {
  const years = Array.from({ length: LAST_PUBLISHED_BS_YEAR - FIRST_BS_YEAR + 1 }, (_, i) => LAST_PUBLISHED_BS_YEAR - i);
  return (
    <form className="cal-form" action="/calendar" method="get">
      <label className="cal-field">
        Year (BS)
        <select name="y" defaultValue={year}>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </label>
      <label className="cal-field">
        Month
        <select name="m" defaultValue={month + 1}>
          {BS_MONTHS.map((m, i) => <option key={m.slug} value={i + 1}>{m.en}</option>)}
        </select>
      </label>
      <button type="submit" className="btn btn-ghost">Go</button>
    </form>
  );
}

export function MonthView({ year, month, today }: { year: number; month: number; today: string }) {
  const grid = monthGrid(year, month)!;
  const festivals = monthFestivals(year, month, FESTIVALS);
  const { prev, next } = neighbours(year, month);
  const name = (p: { year: number; month: number }) => `${BS_MONTHS[p.month].en} ${p.year}`;

  // Each festival once, with every day of the month it covers: on a phone the grid shows only dots.
  const spans = festivalSpans(year, month, FESTIVALS);

  // Public holidays, for the year we hold the Government's notice for.
  const holidays = year === HOLIDAYS_YEAR ? holidaysByDay() : new Map<string, ReturnType<typeof datedHolidays>>();
  const first = bsToAd(year, month, 1)!;
  const last = bsToAd(year, month, daysInBsMonth(year, month)!)!;
  const monthHolidays = year === HOLIDAYS_YEAR ? datedHolidays().filter((h) => h.end >= first && h.start <= last) : [];

  return (
    <>
      <div className="cal-bar">
        <p className="cal-span">{monthSpan(year, month)} · {daysInBsMonth(year, month)} days</p>
        <nav className="cal-bar-nav" aria-label="Months">
          {prev && <Link className="btn btn-ghost" href={monthPath(prev.year, prev.month)} rel="prev">← {name(prev)}</Link>}
          {next && <Link className="btn btn-ghost" href={monthPath(next.year, next.month)} rel="next">{name(next)} →</Link>}
        </nav>
      </div>

      <table className="cal-grid">
        <caption className="sr-only">
          {BS_MONTHS[month].en} {year} in the Bikram Sambat calendar, with the Gregorian date of each day
        </caption>
        <thead>
          <tr>
            {WEEKDAYS.map((w, i) => (
              <th key={w.en} scope="col" className={i === 6 ? 'cal-sat' : undefined} abbr={w.en}>
                <span className="t-deva" lang="ne" aria-hidden="true">{w.neShort}</span>
                {w.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.map((week, wi) => (
            <tr key={wi}>
              {week.map((cell, di) => {
                if (!cell) return <td key={di} className="cal-empty" />;
                const [, m, d] = cell.ad.split('-').map(Number);
                const isToday = cell.ad === today;
                const fests = festivals.get(cell.ad) ?? [];
                const off = holidays.get(cell.ad) ?? [];
                const offForAll = off.some((h) => h.for === 'all');
                // The one the tag and the spoken text name: a holiday for everyone before one for some.
                const mark = off.find((h) => h.for === 'all') ?? off[0];
                // A holiday for everyone is a red day, like a Saturday.
                const cls = [cell.weekday === 6 || offForAll ? 'cal-sat' : '', isToday ? 'cal-today' : ''].filter(Boolean).join(' ') || undefined;
                return (
                  <td key={di} id={`d${cell.day}`} className={cls} aria-current={isToday ? 'date' : undefined}>
                    <div className="cal-day">
                      <span className="cal-bs" lang="ne" aria-hidden="true">{toNpDigits(cell.day)}</span>
                      {/* Read out in full; the short visible date drops its month on a phone. */}
                      <span className="sr-only">
                        {bsLabel({ year, month, day: cell.day })}, {WEEKDAYS[cell.weekday].en}, {adLabel(cell.ad)}
                        {mark && `, ${offForAll ? 'public holiday' : 'holiday for some'}${mark.area ? ` in ${mark.area}` : ''}: ${mark.name}`}
                      </span>
                      <time className="cal-ad" dateTime={cell.ad} aria-hidden="true">
                        <span className="cal-ad-month">{AD_MONTH[m - 1]} </span>{d}
                      </time>
                    </div>
                    {isToday && <span className="cal-today-tag">Today</span>}
                    {mark && (
                      <Link className={offForAll ? 'cal-off' : 'cal-off cal-off-some'} href={`/holidays#${mark.id}`} aria-hidden="true" tabIndex={-1}>
                        {offForAll ? (mark.area ? `Holiday: ${mark.area.replace(/^the /, '')}` : 'Holiday') : 'Holiday for some'}
                      </Link>
                    )}
                    {fests.map((f) => (
                      <Link key={f.slug} className="cal-fest" href={`/festival/${f.slug}`}>{f.name}</Link>
                    ))}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-meta mt-3">
        {year === HOLIDAYS_YEAR ? 'Saturdays (the weekly day off) and public holidays for everyone are in red.' : 'Saturday, in red, is the weekly day off in Nepal.'} Small numbers are the Gregorian date.
      </p>

      {monthHolidays.length > 0 && (
        <section className="mt-12">
          <h2 className="t-eyebrow mb-4">Public holidays this month</h2>
          <ul className="cal-list">
            {monthHolidays.map((h) => {
              // The days of this month it covers: Dashain starts on the last day of Asoj and runs into Kartik.
              const from = h.start < first ? first : h.start;
              const to = h.end > last ? last : h.end;
              const a = adToBs(from)!.day, b = adToBs(to)!.day;
              return (
                <li key={h.id}>
                  <span className="cal-list-date">{a === b ? a : `${a}–${b}`} {BS_MONTHS[month].en} · {adRange(from, to)}</span>
                  <Link href={`/holidays#${h.id}`}>{h.name}</Link>
                  <span className="text-[var(--ink-500)]">{h.for !== 'all' ? `For: ${h.who}` : h.area ? `For everyone in ${h.area}` : 'For everyone'}</span>
                </li>
              );
            })}
          </ul>
          <p className="t-meta mt-3">From the Government&rsquo;s notice for {HOLIDAYS_YEAR}. <Link className="underline underline-offset-4" href="/holidays">All public holidays</Link></p>
        </section>
      )}

      {spans.length > 0 && (
        <section className="mt-12">
          <h2 className="t-eyebrow mb-4">Festivals this month</h2>
          <ul className="cal-list">
            {spans.map((s) => (
              <li key={s.festival.slug}>
                <span className="cal-list-date">
                  {s.fromDay === s.toDay ? s.fromDay : `${s.fromDay}–${s.toDay}`} {BS_MONTHS[month].en} · {adRange(s.fromAd, s.toAd)}
                </span>
                <Link href={`/festival/${s.festival.slug}`}>{s.festival.name}</Link>
                <span className="t-deva text-[var(--ink-500)]" lang="ne">{s.festival.nepaliName}</span>
                {(s.beganEarlier || s.continues) && (
                  <span className="text-[var(--ink-500)]">
                    {s.beganEarlier && s.continues ? 'began last month and runs into the next' : s.beganEarlier ? 'began last month' : 'runs into next month'}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** The twelve months of a year as small grids, each linking to its page. */
export function YearView({ year, today }: { year: number; today: string }) {
  return (
    <div className="cal-year">
      {BS_MONTHS.map((mo, month) => {
        const grid = monthGrid(year, month)!;
        return (
          <section key={mo.slug} className="cal-mini">
            <div className="cal-mini-head">
              <h2><Link href={monthPath(year, month)}>{mo.en}</Link></h2>
              <span className="t-deva text-[var(--ink-500)]" lang="ne">{mo.ne}</span>
            </div>
            <p className="cal-mini-span">{monthSpanShort(year, month)}</p>
            <table aria-label={`${mo.en} ${year}`}>
              <thead>
                <tr>{WEEKDAYS.map((w, i) => <th key={w.en} scope="col" abbr={w.en} className={i === 6 ? 'cal-sat' : undefined}>{w.short[0]}</th>)}</tr>
              </thead>
              <tbody>
                {grid.map((week, wi) => (
                  <tr key={wi}>
                    {week.map((cell, di) => (
                      <td key={di} className={cell ? [cell.weekday === 6 ? 'cal-sat' : '', cell.ad === today ? 'cal-mini-today' : ''].filter(Boolean).join(' ') || undefined : undefined}>
                        {cell ? cell.day : ''}
                        {cell?.ad === today && <span className="sr-only"> (today)</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
    </div>
  );
}
