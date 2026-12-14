import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ROADS, ROADS_NOTE, ROADS_NO_TIME, leftOut, pairKind, pairPath, roadlessOf, roadsFrom, townName } from '@/lib/distances';
import '@/components/ui/combobox.css';
import './distance.css';
import { ToolsFrame } from '@/components/tools/tools-frame';

export const metadata: Metadata = {
  title: 'Road distances between towns in Nepal',
  description: 'How far it is by road from Kathmandu, Pokhara, Bharatpur, Biratnagar, Butwal and Nepalgunj to the other towns, in kilometres, each with the road drawn on a map. Measured on OpenStreetMap\'s roads.',
  alternates: { canonical: 'https://onnepal.com/distance' },
  openGraph: { title: 'Road distances between towns in Nepal', description: 'Kilometres by road from six towns to the others, each with the road on a map.', url: 'https://onnepal.com/distance', type: 'website' },
};

// The form's answer depends on the address: `?from=` and `?to=`.
export const dynamic = 'force-dynamic';

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const km = (n: number) => `${n.toLocaleString('en-US')} km`;

export default async function DistanceIndex({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const from = first(q.from).toLowerCase();
  const to = first(q.to).toLowerCase();
  const known = (s: string) => ROADS.towns.includes(s);

  // The form: a pair we hold goes to its page.
  let problem: string | null = null;
  if (from && to) {
    const path = known(from) && known(to) ? pairPath(from, to) : null;
    if (path) redirect(path);
    if (!known(from) || !known(to)) problem = 'Choose two towns from the lists.';
    else if (from === to) problem = 'Choose two different towns.';
    else if (roadlessOf(from, to) && !pairKind(from, to)) problem = `No road distance is given to ${townName(roadlessOf(from, to)!)}: the routing engine has no road it can drive near it.`;
    else if (leftOut(from, to)) problem = `No figure is given for ${townName(from)} and ${townName(to)}: every route the routing engine offered between them runs through India.`;
    else if (!pairKind(from, to)) problem = `No road distance is held between ${townName(from)} and ${townName(to)}: one of the two has to be ${ROADS.hubs.map(townName).join(', ').replace(/, ([^,]*)$/, ' or $1')}.`;
  }

  const hub = known(from) && roadsFrom(from).length > 0 ? from : ROADS.hubs[0];
  const rows = roadsFrom(hub);
  const cutOff = ROADS.towns.filter((t) => Object.hasOwn(ROADS.noRoad, t));
  const throughIndia = ROADS.towns.filter((t) => leftOut(hub, t));
  const sorted = [...ROADS.towns].sort((x, y) => townName(x).localeCompare(townName(y), 'en'));

  return (
    <main>
      <ToolsFrame path="/distance">
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Map · Road distances</div>
        <h1 className="page-hero-title">How far, <em>by road.</em></h1>
        <p className="page-hero-sub">
          Kilometres by road from {ROADS.hubs.map(townName).join(', ').replace(/, ([^,]*)$/, ' and $1')} to the other towns OnNepal has a page for,
          each with the road drawn on a map.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12">
        <section aria-labelledby="dist-find-h">
          <h2 id="dist-find-h" className="t-display mb-4" style={{ fontSize: 24 }}>Between two towns</h2>
          <form method="get" action="/distance" className="dist-form">
            <label>
              From
              <select name="from" className="dd-select" defaultValue={known(from) ? from : ROADS.hubs[0]}>
                {sorted.map((t) => <option key={t} value={t}>{townName(t)}</option>)}
              </select>
            </label>
            <label>
              To
              <select name="to" className="dd-select" defaultValue={known(to) ? to : ROADS.hubs[1]}>
                {sorted.map((t) => <option key={t} value={t}>{townName(t)}</option>)}
              </select>
            </label>
            <button type="submit" className="btn btn-primary">Show the distance</button>
          </form>
          {problem && <p className="dist-note" role="alert">{problem}</p>}
          <p className="dist-note">One of the two has to be one of the six towns above: every figure here is a route that was drawn and checked, and those are the pairs that were.</p>
        </section>

        <section id="table" aria-labelledby="dist-table-h" style={{ scrollMarginTop: 96 }}>
          <h2 id="dist-table-h" className="t-display mb-4" style={{ fontSize: 24 }}>By road from {townName(hub)}</h2>
          <nav aria-label="Choose the town to measure from" className="dist-hubs mb-5">
            {ROADS.hubs.map((h) => <Link key={h} href={`/distance?from=${h}#table`} aria-current={h === hub ? 'true' : undefined}>{townName(h)}</Link>)}
          </nav>
          <ul className="dist-list dist-table">
            {rows.map((r) => (
              <li key={r.slug}><Link href={pairPath(hub, r.slug) ?? '/distance'}>{townName(r.slug)}</Link><span>{km(r.km)}</span></li>
            ))}
          </ul>
          {throughIndia.length > 0 && (
            <p className="dist-note">
              No figure for {throughIndia.map(townName).join(', ').replace(/, ([^,]*)$/, ' or $1')}: every route the routing engine offered from {townName(hub)} runs through India, and only routes inside Nepal are kept.
            </p>
          )}
          {cutOff.length > 0 && (
            <p className="dist-note">
              No road distance for {cutOff.map(townName).join(', ').replace(/, ([^,]*)$/, ' or $1')}: the routing engine has no road it can drive near the point we place {cutOff.length === 1 ? 'it' : 'them'} at.
            </p>
          )}
        </section>

        <section aria-labelledby="dist-how-h" className="max-w-2xl">
          <h2 id="dist-how-h" className="t-eyebrow mb-3">How these were worked out</h2>
          <p className="dist-lead">{ROADS_NOTE}</p>
          <p className="dist-lead">{ROADS_NO_TIME}</p>
          <p className="dist-lead">
            Checked against widely published road lengths before anything was kept: Kathmandu to Pokhara came out at 200 km (200 published),
            Kathmandu to Bharatpur at 146 km (146) and Pokhara to Butwal at 159 km (160). A rebuild that strays more than 5% from those is not kept.
          </p>
          <p className="dist-note">
            Roads: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> (ODbL 1.0); the distances and the route lines are offered on the same terms.
            Routing: <a href="https://project-osrm.org" target="_blank" rel="noopener noreferrer">OSRM</a>. Worked out on {new Date(`${ROADS.built}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}.
          </p>
        </section>
      </div>
    </ToolsFrame>
    </main>
  );
}
