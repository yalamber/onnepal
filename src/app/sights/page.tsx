import type { Metadata } from 'next';
import Link from 'next/link';
import {
  KIND_LABEL, SIGHTS, SIGHTS_BUILT, heritageSites, kindLine, nearLine, sightMapHref, sightsByGroup, valleyZones, wikipediaUrl, type Sight,
} from '@/lib/sights';
import { townPathOf } from '@/lib/sights/near';
import '@/components/sights/sights.css';

const URL = 'https://onnepal.com/sights';
const TITLE = 'Places to See in Nepal: World Heritage sites, temples, lakes and more, on a map';
const DESCRIPTION = `Nepal's four World Heritage sites and ${SIGHTS.length - 4} temples, stupas, monasteries, palaces, museums, lakes, waterfalls and caves, each with its place on the map and its Wikipedia article.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: { title: TITLE, description: DESCRIPTION, url: URL, siteName: 'OnNepal', type: 'website' },
};

// The map reads its view from the address: plain links, so it opens on the place.
// Zoom 8 is where the layer starts to show more than the World Heritage sites.
const MAP_ALL = '/map#map=8/28.2/84.2/0/0&b=streets&o=sights';
const API = '/api/sights';

/** What each World Heritage property is, in a line, by Wikidata item. From UNESCO's list entries. */
const HERITAGE_NOTE: Record<string, string> = {
  Q9213: 'The birthplace of the Buddha. Inscribed in 1997.',
  Q970717: 'Seven groups of monuments in and around Kathmandu, Patan and Bhaktapur. Inscribed in 1979.',
  Q1075023: 'Lowland forest and grassland, home to the one-horned rhinoceros and the Bengal tiger. Inscribed in 1984.',
  Q2211959: 'The high country around Mount Everest (Sagarmatha). Inscribed in 1979.',
};
const VALLEY = 'Q970717';
const UNESCO = 'https://whc.unesco.org/en/statesparties/np';

const longDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function jsonLd(sites: Sight[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'World Heritage sites in Nepal',
    url: URL,
    itemListElement: sites.map((s, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'TouristAttraction',
        name: s.name,
        geo: { '@type': 'GeoCoordinates', latitude: s.lat, longitude: s.lon },
        address: { '@type': 'PostalAddress', addressCountry: 'NP' },
        sameAs: [wikipediaUrl(s.wiki), `https://www.wikidata.org/wiki/${s.id}`],
      },
    })),
  };
}

/** The place's name, as the link to it on the map; then its article. Each link says which place it is for. */
function Named({ s }: { s: Sight }) {
  return s.noPin ? <span className="sg-name">{s.name}</span> : <a className="sg-name" href={sightMapHref(s)} title="Show on the map">{s.name}</a>;
}
function Article({ s }: { s: Sight }) {
  return <a href={wikipediaUrl(s.wiki)} aria-label={`${s.name} on Wikipedia`}>Wikipedia</a>;
}

export default function SightsPage() {
  const sites = heritageSites();
  const zones = valleyZones();
  const groups = sightsByGroup();

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(sites)).replace(/</g, '\\u003c') }} />
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Places to see · <span className="t-deva" lang="ne">घुम्ने ठाउँ</span></div>
        <h1 className="page-hero-title">Places to see <em>in Nepal.</em></h1>
        <p className="page-hero-sub">
          The four World Heritage sites, and {SIGHTS.length - sites.length} temples, stupas, monasteries, palaces, museums, lakes,
          waterfalls, caves and landmarks, each with its place on the map.
        </p>
        <nav className="sg-nav" aria-label="On this page">
          <a className="btn btn-primary" href={MAP_ALL}>See them on the map</a>
          <a className="btn btn-ghost" href="#heritage">World Heritage</a>
          {groups.map((g) => <a key={g.key} className="btn btn-ghost" href={`#${g.key}`}>{g.title}</a>)}
        </nav>
      </div>

      <div className="page-shell pb-24">
        <section id="heritage" className="sg-group" style={{ marginTop: 0 }} aria-labelledby="sg-heritage">
          <h2 id="sg-heritage" className="t-eyebrow">World Heritage sites · {sites.length}</h2>
          <p className="sg-what" style={{ marginTop: 8 }}>
            As inscribed by <a className="underline underline-offset-4" href={UNESCO}>UNESCO</a>. A name opens the map there.
          </p>
          <div className="sg-heritage">
            {sites.map((s) => (
              <article key={s.id} className="sg-card">
                <h3><Named s={s} /></h3>
                <p>{HERITAGE_NOTE[s.id] ?? KIND_LABEL[s.kind]}</p>
                {s.id === VALLEY && (
                  <ul className="sg-zones">
                    {zones.map((z) => (
                      <li key={z.id}><a href={sightMapHref(z)}>{z.name}</a></li>
                    ))}
                  </ul>
                )}
                <p className="sg-links"><Article s={s} /></p>
              </article>
            ))}
          </div>
        </section>

        {groups.map((g) => (
          <section key={g.key} id={g.key} className="sg-group" aria-labelledby={`sg-${g.key}`}>
            <h2 id={`sg-${g.key}`} className="t-eyebrow">{g.title} · {g.sights.length}</h2>
            <ul className="sg-list">
              {g.sights.map((s) => (
                <li key={s.id} id={s.id}>
                  <Named s={s} />
                  {s.ne && <>{' '}<span className="t-deva text-[var(--ink-500)]" lang="ne">{s.ne}</span></>}
                  <span className="sg-what">
                    {kindLine(s)}
                    {nearLine(s) && (townPathOf(s)
                      ? <>, {nearLine(s)!.replace(s.near!, '')}<Link href={townPathOf(s)!}>{s.near}</Link></>
                      : `, ${nearLine(s)}`)}
                    {s.rough ? ' (position approximate)' : ''}
                    {' · '}<Article s={s} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <p className="sg-note">
          This is not a complete list of anything. It is the places in Nepal
          that <a href="https://www.wikidata.org">Wikidata</a> (CC0) classes as one of these kinds and that have both a
          position there and an article in English Wikipedia, read on {longDate(SIGHTS_BUILT)}. A well-known place can be
          missing because it is classed differently there, has no article, or because its position could not be
          confirmed: each one is compared with the position its article gives, and left out where the two disagree
          until it has been checked. A few positions are given only to about a kilometre and are marked approximate.
          The distance is to the nearest town OnNepal lists, in a straight line. The World Heritage sites, their years
          and the seven zones of the Kathmandu Valley site are as <a href={UNESCO}>UNESCO lists them</a>. For what is happening at these places,
          see <Link href="/whats-on">what&rsquo;s on</Link>; for walking between them, the <Link href="/treks">treks</Link>.
          The list is free as JSON at <a href={API}>{API}</a>.
        </p>
      </div>
    </main>
  );
}
