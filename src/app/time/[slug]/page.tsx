import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LiveClock, RefreshWhenStale } from '@/components/time/live-clock';
import { diasporaCityBySlug } from '@/lib/nepal-cities';
import {
  NEPAL_TZ, callingHours, clockParts, diffFromNepal, diffLabel, durationLabel, hourTable, longDate, nextChange, offsetLabel, offsetMinutes, timeLabel,
} from '@/lib/nepal-time';
import { timePath } from '@/lib/time-cities';
import '@/components/time/time.css';

interface Props { params: Promise<{ slug: string }> }

// Clocks, and a difference that changes on some days: rendered per request.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const city = diasporaCityBySlug((await params).slug);
  if (!city) return { title: 'City not found', robots: { index: false } };
  const now = new Date();
  const minutes = diffFromNepal(city.tz, now);
  const change = nextChange(city.tz, now);
  // A search result is read long after it was written: where the difference changes during the
  // year the title does not carry one figure, and the description gives both.
  const title = change
    ? `Time difference between Nepal and ${city.name}, and the time in both now`
    : `Time difference between Nepal and ${city.name}: ${durationLabel(minutes)}`;
  const figures = change
    ? `${city.name} is ${diffLabel(minutes)}, or ${durationLabel(minutes + change.after - change.before)} when its clocks change`
    : `${city.name} is ${diffLabel(minutes)} all year`;
  const description = `The time in Nepal and in ${city.name}, ${city.country}, right now; the hours that suit a call; and every hour of the day side by side. ${figures}.`;
  const url = `https://onnepal.com${timePath(city.slug)}`;
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, siteName: 'OnNepal', type: 'website' } };
}

export default async function CityTimePage({ params }: Props) {
  const city = diasporaCityBySlug((await params).slug);
  if (!city) notFound();
  const now = new Date();
  const diff = diffFromNepal(city.tz, now);
  const there = clockParts(city.tz, now);
  const nepal = clockParts(NEPAL_TZ, now);
  const change = nextChange(city.tz, now);
  // Within a day of a clock change the hours below are given for after it: that is when a call
  // planned from this page will be made.
  const soon = change && change.at.getTime() - now.getTime() < 86_400_000 ? change : null;
  const basis = soon ? soon.at : now;
  const windows = callingHours(city.tz, basis);
  const rows = hourTable(city.tz, basis);
  const noon = hourTable(city.tz, now)[12];
  const dayWord = (d: -1 | 0 | 1) => (d === -1 ? 'the day before' : d === 1 ? 'the next day' : '');
  const changeThere = change ? clockParts(city.tz, change.at) : null;
  const changeNepal = change ? clockParts(NEPAL_TZ, change.at) : null;

  return (
    <main>
      <RefreshWhenStale tz={city.tz} />
      <div className="page-hero">
        <div className="t-eyebrow">
          <span className="dot" /> <Link href="/time">Nepal time</Link> · {city.flag} {city.country}
        </div>
        <h1 className="page-hero-title">Nepal and <em>{city.name}.</em></h1>
        <p className="page-hero-sub">
          {city.name} is {diffLabel(diff)}{diff === 0 ? '' : `: when it is noon in Nepal it is ${noon.there} in ${city.name}${noon.day ? `, ${dayWord(noon.day)}` : ''}`}.
        </p>
        <div className="tm-pair">
          <div className="tm-card">
            <h2>Nepal</h2>
            <p className="tm-now" style={{ margin: 0 }}><LiveClock tz={NEPAL_TZ} initial={now.getTime()} seconds day /></p>
            <p>{longDate(nepal.date)} · {offsetLabel(offsetMinutes(NEPAL_TZ, now))}</p>
          </div>
          <div className="tm-card">
            <h2>{city.name}</h2>
            <p className="tm-now" style={{ margin: 0 }}><LiveClock tz={city.tz} initial={now.getTime()} seconds day /></p>
            <p>{longDate(there.date)} · {offsetLabel(offsetMinutes(city.tz, now))}</p>
          </div>
        </div>
      </div>

      <div className="page-shell pb-24">
        <section aria-labelledby="tm-change">
          <h2 id="tm-change" className="t-eyebrow">Does the difference change?</h2>
          {change ? (
            <p className="tm-note">
              Yes. {city.name} moves its clocks {change.after > change.before ? 'forward' : 'back'} by {durationLabel(change.after - change.before)} on{' '}
              <strong>{longDate(changeThere!.date)}</strong> ({city.name}&rsquo;s date; in Nepal that is {timeLabel(changeNepal!.hour, changeNepal!.minute)}
              {changeNepal!.date !== changeThere!.date ? ` on ${longDate(changeNepal!.date)}` : ' the same day'}).
              Nepal never moves its own. From then {city.name} is{' '}
              <strong>{diffLabel(diff + (change.after - change.before))}</strong>, until its clocks change again.
            </p>
          ) : (
            <p className="tm-note">
              No. Neither Nepal nor {city.name} moves its clocks during the year, so {city.name} is always {diffLabel(diff)}.
            </p>
          )}
        </section>

        <section className="tm-group" aria-labelledby="tm-call">
          <h2 id="tm-call" className="t-eyebrow">A good time to call</h2>
          <p className="tm-note" style={{ marginTop: 8 }}>
            When it is between 7 in the morning and 10 at night in both places (our rule of thumb for waking hours)
            {soon ? `, once ${city.name}'s clocks have changed` : ''}:
          </p>
          <ul className="tm-windows">
            {windows.map((w) => (
              <li key={w.nepalFrom}>
                <strong>{w.nepalFrom} to {w.nepalTo}</strong> in Nepal, which is <strong>{w.thereFrom} to {w.thereTo}</strong> in {city.name}
                {w.thereDay === -1 ? ', the evening before' : w.thereDay === 1 ? ', the next day' : ''}.
              </li>
            ))}
          </ul>
        </section>

        <section className="tm-group" aria-labelledby="tm-hours">
          <h2 id="tm-hours" className="t-eyebrow">Hour by hour{soon ? ' (after the clocks change)' : ''}</h2>
          <table className="tm-table tm-hours">
            <thead>
              <tr>
                <th scope="col">In Nepal</th>
                <th scope="col">In {city.name}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.nepalHour} className={r.awake ? undefined : 'tm-night'}>
                  <th scope="row">{r.nepal}</th>
                  <td>{r.there}{r.day ? <span className="tm-sub">{dayWord(r.day)}</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <p className="tm-small">
          Worked out from the time-zone rules for {city.name} ({city.tz.replace(/_/g, ' ')}) and Nepal ({NEPAL_TZ}) as they stand today;
          a government can change its rules, and the page follows once devices carry the change. The clocks follow your
          device&rsquo;s own clock. Hours in grey are night in one place or the other.
          More for Nepalis in {city.name}: <Link href={`/city/${city.slug}`}>the rupee rate, the embassy and guides</Link>.
          All cities: <Link href="/time">Nepal time</Link>.
        </p>
      </div>
    </main>
  );
}
