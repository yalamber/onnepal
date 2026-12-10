import type { Metadata } from 'next';
import Link from 'next/link';
import { TREKS, TREKS_BUILT, type TrekEntry } from '@/lib/treks';
import { mappedAs } from '@/lib/treks/copy';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { listApprovedTreks } from '@/lib/db/queries/shared-treks';
import './treks.css';

export const metadata: Metadata = {
  title: 'Treks of Nepal: maps, elevation profiles and GPX downloads',
  description: `${TREKS.length} trekking routes in Nepal, drawn from OpenStreetMap, each with a map, an elevation profile, length and highest point, and free GPX and KML downloads.`,
  alternates: { canonical: 'https://onnepal.com/treks' },
};

const PROVINCE_ORDER = ['Koshi', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim', 'Madhesh'];

function builtOn(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export default async function TreksPage({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const { sort } = await searchParams;
  // Treks shared by members and approved by an admin (none if the table is not there yet).
  const shared = await listApprovedTreks(getDb(getD1Database())).catch(() => []);
  const byHeight = sort === 'height';
  const sorted = [...TREKS].sort((a, b) => (byHeight ? (b.highM ?? 0) - (a.highM ?? 0) : b.lengthKm - a.lengthKm));

  const groups = new Map<string, TrekEntry[]>();
  for (const t of sorted) {
    const region = t.provinces[0] ?? 'Elsewhere';
    groups.set(region, [...(groups.get(region) ?? []), t]);
  }
  const regions = [...groups.keys()].sort((a, b) => {
    const ia = PROVINCE_ORDER.indexOf(a);
    const ib = PROVINCE_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  return (
    <main>
      <div className="trek-hero">
        <h1 className="t-display trek-title">Treks of Nepal</h1>
        <p className="trek-lead">
          {TREKS.length} trekking routes, each with a map, an elevation profile and a file you can download
          and take with you. Nearly all the lines come from OpenStreetMap, drawn by volunteers.
        </p>
        <p className="trek-note">
          Most of these are what OpenStreetMap has mapped as named routes, so this is not every trek in Nepal.
          A few well-known treks it has no route for (Poon Hill, Upper Mustang, Gokyo) were traced by OnNepal along
          its paths and are marked. Each page says how complete its line is.
          For planning. Do not rely on it for navigation.
        </p>
        <p className="trek-sort">
          <span>Sort by</span>
          <Link href="/treks" aria-current={!byHeight}>Length</Link>
          <Link href="/treks?sort=height" aria-current={byHeight}>Highest point</Link>
        </p>
      </div>

      <div className="trek-shell">
        {regions.map((region) => (
          <section key={region} className="trek-section" aria-labelledby={`region-${region}`}>
            <h2 id={`region-${region}`}>{region === 'Elsewhere' ? region : `${region} Province`}</h2>
            <table className="trek-list">
              <thead>
                <tr>
                  <th scope="col">Trek</th>
                  <th scope="col" className="num">Length</th>
                  <th scope="col" className="num">Highest point</th>
                  <th scope="col" className="hide-narrow">Mapped as</th>
                </tr>
              </thead>
              <tbody>
                {(groups.get(region) ?? []).map((t) => (
                  <tr key={t.slug}>
                    <td><Link href={`/treks/${t.slug}`}>{t.name}</Link>{(t.sections > 1 || t.traced) && <small className="trek-mark">{mappedAs(t)}</small>}</td>
                    <td className="num">{t.lengthKm} km</td>
                    <td className="num">{t.highM == null ? '—' : `${t.highM.toLocaleString('en-US')} m`}</td>
                    <td className="hide-narrow">{mappedAs(t)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}

        {shared.length > 0 && (
          <section className="trek-section" aria-labelledby="shared-h">
            <h2 id="shared-h">Shared by members</h2>
            <table className="trek-list">
              <thead>
                <tr>
                  <th scope="col">Trek</th>
                  <th scope="col" className="num">Length</th>
                  <th scope="col" className="num">Highest point</th>
                  <th scope="col" className="hide-narrow">Shared by</th>
                </tr>
              </thead>
              <tbody>
                {shared.map((t) => (
                  <tr key={t.slug}>
                    <td><Link href={`/treks/shared/${t.slug}`}>{t.name}</Link><small className="trek-mark">Shared by {t.by}</small></td>
                    <td className="num">{Math.round(t.lengthM / 100) / 10} km</td>
                    <td className="num">{t.stats ? `${t.stats.highM.toLocaleString('en-US')} m` : '—'}</td>
                    <td className="hide-narrow">{t.by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <p className="trek-source">
          Walked a trek that is missing here? <Link href="/treks/suggest">Share your recording of it</Link>; it is looked over before it appears.
        </p>

        <p className="trek-source">
          Trek lines © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap</a> contributors,
          Open Database License. Heights from Mapzen/AWS terrain tiles. Data as of {builtOn(TREKS_BUILT)}.
          A trek spanning several provinces is listed under the first one its line reaches.
          See the OpenStreetMap routes together on <Link href="/map#o=provinces,treks">the map</Link>; a traced trek opens on the map from its own page.
        </p>
      </div>
    </main>
  );
}
