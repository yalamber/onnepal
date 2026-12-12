import type { Metadata } from 'next';
import Link from 'next/link';
import { LiveClock, RefreshWhenStale } from '@/components/time/live-clock';
import { NEPAL_TZ, clockParts, diffFromNepal, diffShort, longDate, offsetLabel, offsetMinutes } from '@/lib/nepal-time';
import { timeCitiesByRegion, timePath } from '@/lib/time-cities';
import { adToBs, bsLabelNe } from '@/lib/calendar/bs';
import '@/components/time/time.css';

const PAGE = 'https://onnepal.com/time';
const TITLE = 'Nepal Time Now, and the time difference with the Gulf, Malaysia, Japan, the UK, the US and Australia';
const DESCRIPTION =
  'The time in Nepal right now (Nepal Standard Time, UTC+5:45, with no daylight saving), and how far ahead or behind Doha, Dubai, Kuala Lumpur, Tokyo, Seoul, London, New York, Sydney and other cities are.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PAGE },
  openGraph: { title: TITLE, description: DESCRIPTION, url: PAGE, siteName: 'OnNepal', type: 'website' },
};

// A clock: rendered per request, then kept by the browser.
export const dynamic = 'force-dynamic';

export default function TimePage() {
  const now = new Date();
  const nepal = clockParts(NEPAL_TZ, now);
  const bs = adToBs(nepal.date);
  const groups = timeCitiesByRegion();

  return (
    <main>
      <RefreshWhenStale />
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Nepal time · <span className="t-deva" lang="ne">नेपालको समय</span></div>
        <h1 className="page-hero-title">The time <em>in Nepal.</em></h1>
        <p className="tm-now" style={{ marginTop: 20 }}>
          <LiveClock tz={NEPAL_TZ} initial={now.getTime()} seconds day />
        </p>
        <p className="page-hero-sub">
          {longDate(nepal.date)}
          {bs && <>, <Link className="underline underline-offset-4" href="/calendar"><span className="t-deva" lang="ne">{bsLabelNe(bs)}</span></Link></>}.
          Nepal Standard Time is {offsetLabel(offsetMinutes(NEPAL_TZ, now))} all year: the clocks never change.
        </p>
      </div>

      <div className="page-shell pb-24">
        {groups.map((g, gi) => (
          <section key={g.region} className="tm-group" style={gi === 0 ? { marginTop: 0 } : undefined} aria-labelledby={`tm-${gi}`}>
            <h2 id={`tm-${gi}`} className="t-eyebrow">{g.region}</h2>
            <table className="tm-table">
              <thead>
                <tr>
                  <th scope="col">City</th>
                  <th scope="col">Time there now</th>
                  <th scope="col">Against Nepal</th>
                </tr>
              </thead>
              <tbody>
                {g.cities.map((c) => (
                  <tr key={c.slug}>
                    <th scope="row">
                      <Link href={timePath(c.slug)}>{c.name}</Link>
                      <span className="tm-sub">{c.country}</span>
                    </th>
                    <td><LiveClock tz={c.tz} initial={now.getTime()} day /></td>
                    <td>{diffShort(diffFromNepal(c.tz, now))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}

        <p className="tm-small">
          Choose a city for the hours that suit a call, and the dates its clocks change. Britain, Portugal, most of
          the United States and Canada, and Sydney and Melbourne (not Brisbane) move their clocks twice a year and
          Nepal does not, so the difference with them changes by an hour on their dates. The clocks on this page
          follow your device&rsquo;s own clock, and the time-zone rules are the ones your device and our server carry
          (the IANA time zone database), not a list kept here. The cities are ones with large Nepali communities;
          each has a <Link href="/diaspora">page of its own</Link>.
        </p>
      </div>
    </main>
  );
}
