import type { Metadata } from 'next';
import Link from 'next/link';
import { firstParam } from '@/lib/calendar/bs';
import { NAME_SOURCES, gazetteer, searchNames, type NameHit, type PlaceKind } from '@/lib/gazetteer';
import './names.css';
import { ToolsFrame } from '@/components/tools/tools-frame';

export const metadata: Metadata = {
  title: 'Place Names of Nepal: English and Nepali Names and Spellings of Districts, Municipalities and Towns',
  description:
    'Look up a place in Nepal by any spelling, in English or Nepali: its name as the official boundaries write it, its Nepali name, the other spellings in use, where it is and its Wikidata item. Districts, the 753 local levels, provinces, towns and places to see, with a table and an API to download.',
  alternates: { canonical: 'https://onnepal.com/names' },
};

export const dynamic = 'force-dynamic';

// Files and data, not pages: plain links.
const CSV_URL = '/api/names?format=csv';
const API_EXAMPLE = '/api/names?q=chitwan';

const HOW: Record<NameHit['how'], string> = {
  name: 'its name', nepali: 'its Nepali name', 'other spelling': 'another spelling', starts: 'starts with it', contains: 'contains it',
};
const KINDS: PlaceKind[] = ['province', 'district', 'local level', 'town', 'place to see'];

export default async function NamesPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const q = (firstParam((await searchParams).q) ?? '').slice(0, 100);
  const all = gazetteer();
  // One more than shown, to know whether there are more.
  const found = q ? searchNames(q, all, 51) : [];
  const hits = found.slice(0, 50);
  const counts = KINDS.map((k) => [k, all.filter((e) => e.kind === k).length] as const);

  return (
    <main>
      <ToolsFrame path="/names">
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> For researchers · ठाउँका नाम</div>
        <h1 className="page-hero-title">Place names, <em>every spelling.</em></h1>
        <p className="page-hero-sub">
          Chitwan or Chitawan, Kavre or Kabhrepalanchok, काठमाडौं or Kathmandu: look a place up by any spelling, in English
          or Nepali, and see the name the official boundaries use, its other names and where it is.
        </p>
      </div>
      <div className="page-shell pb-24">
        <form method="get" action="/names" className="nm-form" role="search">
          <label htmlFor="nm-q" className="sr-only">A place name, in English or Nepali</label>
          <input id="nm-q" name="q" defaultValue={q} placeholder="A name, in English or Nepali: Chitwan, धादिङ, Kavre…" maxLength={100} autoComplete="off" />
          <button type="submit" className="btn btn-primary">Look up</button>
        </form>

        {q && (
          <section aria-labelledby="nm-results" className="mt-8">
            <h2 id="nm-results" className="t-display text-xl mb-3">
              {hits.length ? `${found.length > 50 ? 'The first 50 places' : hits.length === 1 ? '1 place' : `${hits.length} places`} for “${q}”` : `Nothing for “${q}”`}
            </h2>
            {!hits.length && <p className="text-[var(--ink-600)]">No place we hold has that name or a name that contains it. Try fewer letters, or the Nepali spelling.</p>}
            {hits.length > 0 && (
              <div className="nm-scroll">
                <table className="nm-table">
                  <thead><tr>
                    <th scope="col">Name</th><th scope="col">Nepali</th><th scope="col">Also written</th>
                    <th scope="col">What and where</th><th scope="col">Matched by</th>
                  </tr></thead>
                  <tbody>
                    {hits.map(({ entry: e, how }, i) => (
                      <tr key={`${e.kind}-${e.name}-${e.district ?? ''}-${i}`}>
                        <td>{e.page ? <Link href={e.page}>{e.name}</Link> : e.name}</td>
                        <td>{e.ne.length ? <span lang="ne">{e.ne.join(', ')}</span> : <span className="nm-none">{e.kind === 'local level' ? 'not held' : ''}</span>}</td>
                        <td>{e.also.join(', ')}</td>
                        <td>
                          {e.detail ? `${e.detail}` : e.kind[0].toUpperCase() + e.kind.slice(1)}
                          {e.kind !== 'province' && (e.district || e.province) ? `, ${[e.district && `${e.district} district`, e.province && `${e.province} province`].filter(Boolean).join(', ')}` : ''}
                          {e.wikidata && <> · <a href={`https://www.wikidata.org/wiki/${e.wikidata}`} rel="noopener" target="_blank">{e.wikidata}</a></>}
                        </td>
                        <td className="nm-how">{HOW[how]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        <section className="mt-12 max-w-3xl text-[0.95rem] text-[var(--ink-600)] grid gap-3" aria-labelledby="nm-about">
          <h2 id="nm-about" className="t-display text-xl text-[var(--ink-900)]">What is here</h2>
          <p>{counts.map(([k, n]) => `${n.toLocaleString('en-US')} ${k === 'place to see' ? 'places to see' : k === 'local level' ? 'local levels' : `${k}s`}`).join(', ')}. {NAME_SOURCES}</p>
          <p>
            Names are compared with capitals, spaces, punctuation and the word &ldquo;district&rdquo; set aside, and with Nepali
            nasals written one way (कंचनपुर and कञ्चनपुर are the same). The local levels&rsquo; Nepali names are the Election
            Commission&rsquo;s, as it wrote them for the 2022 local elections; seven renamed since the boundary maps were drawn
            are found by their new names too. The whole list is a table to download, <a href={CSV_URL}>nepal-place-names.csv</a>,
            and an API, <a href={API_EXAMPLE}>/api/names?q=chitwan</a>. To match a whole table of district names at
            once, <Link href="/map-your-data">put your own data on the map</Link>.
          </p>
        </section>
      </div>
    </ToolsFrame>
    </main>
  );
}
