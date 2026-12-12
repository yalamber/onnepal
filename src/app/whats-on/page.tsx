import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getEventsBetween } from '@/lib/db/queries/events';
import { FESTIVALS, kathmanduDayIso } from '@/lib/festivals';
import { FESTIVAL_PLACES, mapLinkFor } from '@/lib/festival-places';
import { citiesBehindNepal, diasporaCityByName, nepalTownCoords } from '@/lib/nepal-cities';
import { BS_MONTHS, LAST_PUBLISHED_BS_YEAR, WEEKDAYS, adLabel, adToBs, bsLabelNe, monthPath, weekdayOf } from '@/lib/calendar/bs';
import { WHATS_ON_DAYS, addDays, buildWhatsOn, groupWhatsOn, whenLabel, type EventIn, type WhatsOnEntry } from '@/lib/whats-on';
import '@/components/whats-on/whats-on.css';

const URL = 'https://onnepal.com/whats-on';
// Calendar files, not pages: plain links, so the browser hands them to the calendar app.
const ICS = '/whats-on.ics';
const WEBCAL = 'webcal://onnepal.com/whats-on.ics';
// The map reads its layers from the address: a plain link, so it opens with the layer on.
const MAP = '/map#o=whatson';

const TITLE = 'What’s On in Nepal: festivals and events this week and this month';
const DESCRIPTION =
  'What is on in Nepal now and in the next three months: festivals with their dates in both calendars and the places to see them, and events by town. Events for Nepalis abroad are listed apart. With a calendar you can subscribe to.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: URL, types: { 'text/calendar': ICS } },
  openGraph: { title: TITLE, description: DESCRIPTION, url: URL, siteName: 'OnNepal', type: 'website' },
};

// "Today", "in 3 days" and what counts as over all turn at midnight in Nepal: rendered per request.
export const dynamic = 'force-dynamic';

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function jsonLd(items: WhatsOnEntry[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'What’s on in Nepal',
    url: URL,
    itemListElement: items.map((e, i) => {
      const site = e.places[0];
      return {
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': 'Event',
          name: e.title,
          ...(e.nepaliTitle ? { alternateName: e.nepaliTitle } : {}),
          startDate: e.start,
          endDate: e.end,
          url: `https://onnepal.com${e.href}`,
          eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
          location: site
            ? {
                '@type': 'Place',
                name: e.kind === 'event' && e.venue ? `${e.venue}, ${site.name}` : site.name,
                // A festival's own place has a position; an event's pin is only its town's centre.
                ...(site.pin === 'site' ? { geo: { '@type': 'GeoCoordinates', latitude: site.lat, longitude: site.lon } } : {}),
                address: { '@type': 'PostalAddress', ...(site.pin === 'town' ? { addressLocality: site.name } : {}), addressCountry: 'NP' },
              }
            : e.kind === 'event' && e.city
              // A town we do not pin (a district, say): named, with the town as its address.
              ? { '@type': 'Place', name: [e.venue, e.city].filter(Boolean).join(', '), address: { '@type': 'PostalAddress', addressLocality: e.city, addressCountry: 'NP' } }
              : { '@type': 'Country', name: 'Nepal' },
        },
      };
    }),
  };
}

export default async function WhatsOnPage() {
  const now = new Date();
  const today = kathmanduDayIso(now);
  const behind = new Set(citiesBehindNepal(now));
  let events: EventIn[] = [];
  let eventsLoaded = true;
  try {
    // From yesterday: an event in a city where it is still yesterday is still on (see buildWhatsOn).
    events = await getEventsBetween(getDb(getD1Database()), addDays(today, -1), addDays(today, WHATS_ON_DAYS));
  } catch (err) {
    console.error('[whats-on] events failed', err);
    eventsLoaded = false;
  }
  const all = buildWhatsOn({ today, days: WHATS_ON_DAYS, festivals: FESTIVALS, places: FESTIVAL_PLACES, events, townCoords: nepalTownCoords, behind });
  // The page is about Nepal: an event in a city abroad is listed apart, under its own heading.
  const isAbroad = (e: WhatsOnEntry) => e.kind === 'event' && !!e.city && !!diasporaCityByName(e.city);
  const groups = groupWhatsOn(all.filter((e) => !isAbroad(e)), today, behind);
  const abroad = groupWhatsOn(all.filter(isAbroad), today, behind).flatMap((g) => g.items);
  const listed = groups.flatMap((g) => g.items);
  const bs = adToBs(today);
  const anyPins = listed.some((e) => e.places.length > 0);

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(listed)).replace(/</g, '\\u003c') }} />
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> What&rsquo;s on · <span className="t-deva" lang="ne">नेपालमा के हुँदैछ</span></div>
        <h1 className="page-hero-title">What&rsquo;s on <em>in Nepal.</em></h1>
        <p className="page-hero-sub">
          Festivals and events that are on now or start in the next three months.
          Today is {WEEKDAYS[weekdayOf(today)].en}, {adLabel(today)}
          {bs && <> (<Link className="underline underline-offset-4" href="/calendar"><span className="t-deva" lang="ne">{bsLabelNe(bs)}</span></Link>)</>}.
        </p>
        <div className="won-actions">
          {anyPins && <a className="btn btn-primary" href={MAP}>See them on the map</a>}
          <a className="btn btn-ghost" href={WEBCAL}>Subscribe in your calendar</a>
          <a className="btn btn-ghost" href={ICS}>Download the calendar file</a>
        </div>
      </div>

      <div className="page-shell pb-24">
        {groups.length === 0 && eventsLoaded && (
          <p className="text-[var(--ink-700)]">
            Nothing is listed for the next three months. See the <Link className="underline underline-offset-4" href="/festivals">festival calendar</Link> for the year.
          </p>
        )}
        {!eventsLoaded && (
          <p className="text-[var(--ink-500)] mb-8">Events could not be loaded just now, so only festivals are shown. Try again in a few minutes.</p>
        )}

        {groups.map((g) => (
          <section key={g.key} className="won-group" aria-labelledby={`won-${g.key}`}>
            <h2 id={`won-${g.key}`} className="t-eyebrow">{g.title}</h2>
            <ul className="won-list">
              {g.items.map((e) => {
                const [, m, d] = e.start.split('-').map(Number);
                const startBs = adToBs(e.start);
                const onNow = e.start <= today;
                return (
                  <li key={`${e.kind}-${e.id}`} className="won-item">
                    <div className="won-date">
                      <time dateTime={e.start}>
                        <span className="won-day">{d}</span>{' '}
                        <span className="won-month">{MONTH[m - 1]} {e.start.slice(0, 4)}</span>
                      </time>
                      {startBs && (
                        <span className="won-bs">
                          {startBs.year <= LAST_PUBLISHED_BS_YEAR
                            ? <Link href={`${monthPath(startBs.year, startBs.month)}#d${startBs.day}`}>{startBs.day} {BS_MONTHS[startBs.month].en}</Link>
                            : <>{startBs.day} {BS_MONTHS[startBs.month].en}</>}
                        </span>
                      )}
                    </div>
                    <div>
                      <h3 className="won-title">
                        <Link href={e.href}>{e.title}</Link>
                        {e.nepaliTitle && <>{' '}<span className="won-ne t-deva" lang="ne">{e.nepaliTitle}</span></>}
                      </h3>
                      <p className="won-meta">
                        <span className="won-kind">{e.kind === 'festival' ? 'Festival' : 'Event'}</span>
                        {e.kind === 'festival' && e.places.length > 0 && (
                          <>
                            {' · '}{e.places.length > 1 ? 'Main places to see it: ' : 'A main place to see it: '}
                            {e.places.map((p, i) => (
                              <span key={p.name}>
                                {i > 0 && (i === e.places.length - 1 ? ' and ' : ', ')}
                                <a href={mapLinkFor(p, true)}>{p.name}</a>
                              </span>
                            ))}
                          </>
                        )}
                        {e.kind === 'event' && (e.venue || e.city) && <>{' · '}{[e.venue, e.city].filter(Boolean).join(', ')}</>}
                      </p>
                    </div>
                    <p className={`won-when${onNow ? ' won-when-now' : ''}`}>{whenLabel(today, e.start, e.end)}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {abroad.length > 0 && (
          <section className="won-group" aria-labelledby="won-abroad">
            <h2 id="won-abroad" className="t-eyebrow">For Nepalis abroad</h2>
            <ul className="won-list">
              {abroad.map((e) => {
                const [, m, d] = e.start.split('-').map(Number);
                return (
                  <li key={e.id} className="won-item">
                    <div className="won-date">
                      <time dateTime={e.start}>
                        <span className="won-day">{d}</span>{' '}
                        <span className="won-month">{MONTH[m - 1]} {e.start.slice(0, 4)}</span>
                      </time>
                    </div>
                    <div>
                      <h3 className="won-title"><Link href={e.href}>{e.title}</Link></h3>
                      <p className="won-meta">
                        <span className="won-kind">Event</span>{' · '}{[e.venue, e.city].filter(Boolean).join(', ')}
                        {diasporaCityByName(e.city!) && <>, {diasporaCityByName(e.city!)!.country}</>}
                      </p>
                    </div>
                    <p className={`won-when${e.start <= today ? ' won-when-now' : ''}`}>{whenLabel(today, e.start, e.end)}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <p className="won-note">
          Festival days are set year by year and are read from this year&rsquo;s published calendar; a place named for a
          festival is a main place to see it, not the only one. Events are added by OnNepal and listed until their last
          day ends where they are held. More: the <Link href="/festivals">festival calendar</Link>, all <Link href="/events">events</Link>,
          the <Link href="/calendar">Nepali calendar</Link>. The same list is free as JSON at{' '}
          <a href={API}>{API}</a>.
        </p>
      </div>
    </main>
  );
}

// A JSON endpoint, not a page.
const API = '/api/whats-on';
