import type { Metadata } from 'next';
import Link from 'next/link';
import {
  KIND_LABEL, SIGHTS, SIGHTS_BUILT, heritageSites, kindLine, nearLine, sightMapHref, sightsByGroup, valleyZones, wikipediaUrl, type Sight,
} from '@/lib/sights';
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
const MAP_ALL = '/map#o=sights';
const API = '/api/sights';

/** What each World Heritage property is, in a line. From UNESCO's list entries. */
const HERITAGE_NOTE: Record<string, string> = {
  Lumbini: 'The birthplace of the Buddha. Inscribed in 1997.',
  'Kathmandu Valley': 'Seven groups of monuments in and around Kathmandu, Patan and Bhaktapur. Inscribed in 1979.',
  'Chitwan National Park': 'Lowland forest and grassland, home to the one-horned rhinoceros and the Bengal tiger. Inscribed in 1984.',
  'Sagarmatha National Park': 'The high country around Mount Everest (Sagarmatha). Inscribed in 1979.',
};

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

function RowLinks({ s }: { s: Sight }) {
  return (
    <>
      {!s.noPin && <><a href={sightMapHref(s)}>On the map</a>{' · '}</>}
      <a href={wikipediaUrl(s.wiki)} target="_blank" rel="noopener noreferrer">Wikipedia</a>
    </>
  );
}

export default function SightsPage() {
  const sites = heritageSites();
  const zones = valleyZones();
  const groups = sightsByGroup();

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd([...sites, ...zones])).replace(/</g, '\\u003c') }} />
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Places to see · <span className="t-deva" lang="ne">घुम्ने ठाउँ</span></div>
        <h1 className="page-hero-title">Places to see <em>in Nepal.</em></h1>
        <p className="page-hero-sub">
          The four World Heritage sites, and {SIGHTS.length - sites.length} temples, stupas, monasteries, palaces, museums, lakes,
          waterfalls and caves, each with its place on the map.
        </p>
        <nav className="sg-nav" aria-label="On this page">
          <a className="btn btn-primary" href={MAP_ALL}>See them all on the map</a>
          <a className="btn btn-ghost" href="#heritage">World Heritage</a>
          {groups.map((g) => <a key={g.key} className="btn btn-ghost" href={`#${g.key}`}>{g.title}</a>)}
        </nav>
      </div>

      <div className="page-shell pb-24">
        <section id="heritage" className="sg-group" style={{ marginTop: 0 }} aria-labelledby="sg-heritage">
          <h2 id="sg-heritage" className="t-eyebrow">World Heritage sites · {sites.length}</h2>
          <div className="sg-heritage">
            {sites.map((s) => (
              <article key={s.id} className="sg-card">
                <h3>{s.name}</h3>
                <p>{HERITAGE_NOTE[s.name] ?? KIND_LABEL[s.kind]}</p>
                {s.name === 'Kathmandu Valley' && (
                  <ul className="sg-zones">
                    {zones.map((z) => (
                      <li key={z.id}><a href={sightMapHref(z)}>{z.name}</a></li>
                    ))}
                  </ul>
                )}
                <p className="sg-links"><RowLinks s={s} /></p>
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
                  <span className="sg-name">{s.name}</span>
                  <span className="sg-what">
                    {kindLine(s)}{nearLine(s) ? `, ${nearLine(s)}` : ''}{s.rough ? ' (position approximate)' : ''}
                  </span>
                  <span className="sg-row-links"><RowLinks s={s} /></span>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <p className="sg-note">
          This is not a complete list of anything. It is the places of these kinds in Nepal that have both a position
          in <a href="https://www.wikidata.org" target="_blank" rel="noopener noreferrer">Wikidata</a> (CC0) and an article in English
          Wikipedia, read on {longDate(SIGHTS_BUILT)}; many temples, lakes and museums are missing because nobody has written
          one up there yet. Positions are Wikidata&rsquo;s, and a few are given only to about a kilometre. The distance is
          to the nearest town OnNepal lists, in a straight line. For what is happening at these places,
          see <Link href="/whats-on">what&rsquo;s on</Link>; for walking between them, the <Link href="/treks">treks</Link>.
          The list is free as JSON at <a href={API}>{API}</a>.
        </p>
      </div>
    </main>
  );
}
