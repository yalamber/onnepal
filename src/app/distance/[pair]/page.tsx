import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import cityFacts from '@/lib/city-facts.json';
import { ROADS, ROADS_NOTE, ROADS_NO_TIME, orderPair, pairKind, pairPath, parsePairSlug, roadKm, roadLineFile, roadlessOf, roadsFrom, straightKm, townName, viaSample, viaTowns } from '@/lib/distances';
import { cityCoords } from '@/lib/nepal-cities';
import { RouteMap } from '@/components/distance/route-map';
import '../distance.css';

// Nothing here changes between builds of the table.
export const revalidate = 86400;

const FACTS = cityFacts as unknown as Record<string, { district: string; province: string; elevationM: number }>;
const km = (n: number) => `${n.toLocaleString('en-US')} km`;
const dateWords = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function resolve(slug: string) {
  const typed = parsePairSlug(slug);
  const pair = typed ? orderPair(typed[0], typed[1]) : null;
  const kind = pair ? pairKind(pair[0], pair[1]) : null;
  return typed && pair && kind ? { typed, pair, kind } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ pair: string }> }): Promise<Metadata> {
  const found = resolve((await params).pair);
  if (!found) return { title: 'Distance not found', robots: { index: false } };
  const [a, b] = found.pair;
  const A = townName(a);
  const B = townName(b);
  const road = roadKm(a, b);
  const title = road != null ? `${A} to ${B} distance by road: ${km(road)}` : `${A} to ${B}: no road distance`;
  const via = viaSample(viaTowns(a, b));
  const description = road != null
    ? `${A} to ${B} is about ${km(road)} by road${via.length ? `, by way of ${via.map(townName).join(', ').replace(/, ([^,]*)$/, ' and $1')}` : ''}, and ${km(straightKm(a, b) ?? 0)} in a straight line. The road on a map, measured on OpenStreetMap's roads.`
    : `No road distance is given between ${A} and ${B}: the routing engine has no road it can drive near ${townName(roadlessOf(a, b) ?? b)}. They are ${km(straightKm(a, b) ?? 0)} apart in a straight line.`;
  const url = `https://onnepal.com${pairPath(a, b)}`;
  // A page with no figure is kept for those who follow a link to it, but not offered to search engines.
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, type: 'website' }, ...(road == null ? { robots: { index: false } } : {}) };
}

function TownFacts({ slug }: { slug: string }) {
  const f = Object.hasOwn(FACTS, slug) ? FACTS[slug] : null;
  return (
    <li>
      <Link href={`/city/${slug}`}>{townName(slug)}</Link>
      {f && <span>{f.district} district, {f.province} Province · {f.elevationM.toLocaleString('en-US')} m above sea level</span>}
      <span>Weather, places to see and a map on its page</span>
    </li>
  );
}

function OtherRoads({ from, not }: { from: string; not: string }) {
  const all = roadsFrom(from);
  const rows = all.filter((r) => r.slug !== not);
  if (rows.length === 0) return null;
  const shown = rows.slice(0, 8);
  return (
    <section aria-labelledby={`dist-from-${from}`}>
      <h2 id={`dist-from-${from}`} className="t-eyebrow mb-3">By road from {townName(from)}</h2>
      <ul className="dist-list">
        {shown.map((r) => (
          <li key={r.slug}><Link href={pairPath(from, r.slug) ?? '/distance'}>{townName(r.slug)}</Link><span>{km(r.km)}</span></li>
        ))}
      </ul>
      {rows.length > shown.length && <p className="dist-note"><Link href={`/distance?from=${from}#table`}>All {all.length} distances from {townName(from)}</Link></p>}
    </section>
  );
}

export default async function DistancePage({ params }: { params: Promise<{ pair: string }> }) {
  const { pair: slug } = await params;
  const found = resolve(slug);
  if (!found) notFound();
  const [a, b] = found.pair;
  const path = pairPath(a, b)!;
  // One page for a pair: "pokhara-to-kathmandu" is the same road.
  if (`/distance/${slug}` !== path) permanentRedirect(path);

  const A = townName(a);
  const B = townName(b);
  const road = roadKm(a, b);
  const straight = straightKm(a, b);
  const via = viaTowns(a, b);
  const file = roadLineFile(a, b);
  const cut = roadlessOf(a, b);
  const pa = cityCoords(a);
  const pb = cityCoords(b);
  // The full map, framed on the two towns: zoomed so both fit.
  const span = pa && pb ? Math.max(Math.abs(pa.lon - pb.lon), Math.abs(pa.lat - pb.lat) * 1.3, 0.02) : 1;
  const zoom = Math.max(6, Math.min(13, Math.floor(Math.log2(360 / span)) - 1));
  const mapHref = pa && pb ? `/map#map=${zoom}/${((pa.lat + pb.lat) / 2).toFixed(4)}/${((pa.lon + pb.lon) / 2).toFixed(4)}/0/0&b=streets` : '/map';

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/distance">Road distances</Link></div>
        <h1 className="page-hero-title">{A} to <em>{B}.</em></h1>
        {road != null ? (
          <p className="page-hero-sub">
            About <strong>{km(road)}</strong> by road{straight != null && <>, and {km(straight)} in a straight line</>}. {B} to {A} is the same road.
          </p>
        ) : (
          <p className="page-hero-sub">
            No road distance is given{straight != null && <>: the two are {km(straight)} apart in a straight line</>}.
            {cut && ` The nearest road the routing engine can drive is ${(Math.floor(ROADS.noRoad[cut] / 100) / 10).toLocaleString('en-US')} km from the point we place ${townName(cut)} at, and a distance to the end of that road would not be a distance to ${townName(cut)}.`}
          </p>
        )}
      </div>

      <div className="page-shell pb-24 space-y-12">
        {road != null && via.length > 0 && (
          <section aria-labelledby="dist-via-h">
            <h2 id="dist-via-h" className="t-eyebrow mb-3">On the way</h2>
            <p className="dist-lead">
              From {A} the road passes{' '}
              {via.map((v, i) => (
                <span key={v}>{i > 0 && (i === via.length - 1 ? ' and ' : ', ')}<Link href={`/city/${v}`}>{townName(v)}</Link></span>
              ))}
              {' '}before {B}.
            </p>
            <p className="dist-note">Only towns OnNepal has a page for are named, and only where the road goes through them or right past them, not where a side road leads up to them.</p>
          </section>
        )}

        {file && (
          <section aria-labelledby="dist-map-h">
            <h2 id="dist-map-h" className="t-eyebrow mb-3">The road on the map</h2>
            <RouteMap key={file} file={file} />
            <p className="dist-note">The line is the route that was measured. <a href={mapHref}>Open the full map</a> for terrain, satellite and measuring tools.</p>
          </section>
        )}

        <section aria-labelledby="dist-about-h" className="max-w-2xl">
          <h2 id="dist-about-h" className="t-eyebrow mb-3">{road != null ? 'About this figure' : 'Sources'}</h2>
          {road != null && <p className="dist-lead">{ROADS_NOTE}</p>}
          {road != null && <p className="dist-lead">{ROADS_NO_TIME}</p>}
          <p className="dist-note">
            Roads: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> (ODbL 1.0).
            Routing: <a href="https://project-osrm.org" target="_blank" rel="noopener noreferrer">OSRM</a>. Worked out on {dateWords(ROADS.built)}. The distance and the line are offered on the same terms as the roads (ODbL).
          </p>
        </section>

        <section aria-labelledby="dist-towns-h">
          <h2 id="dist-towns-h" className="t-eyebrow mb-3">The two towns</h2>
          <ul className="dist-towns">
            <TownFacts slug={a} />
            <TownFacts slug={b} />
          </ul>
        </section>

        <div className="dist-cols">
          <OtherRoads from={a} not={b} />
          <OtherRoads from={b} not={a} />
        </div>
      </div>
    </main>
  );
}
