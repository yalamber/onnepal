import type { Metadata } from 'next';
import Link from 'next/link';
import { TREKS, TREKS_BUILT, type TrekEntry } from '@/lib/treks';
import './treks.css';

export const metadata: Metadata = {
  title: 'Treks of Nepal: maps, elevation profiles and GPX downloads — OnNepal',
  description: `${TREKS.length} trekking routes in Nepal as mapped in OpenStreetMap, each with a map, an elevation profile, length and highest point, and free GPX and KML downloads.`,
  alternates: { canonical: 'https://onnepal.com/treks' },
};

const PROVINCE_ORDER = ['Koshi', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim', 'Madhesh'];

function mappedAs(t: TrekEntry): string {
  if (t.completeness === 'fragmentary' || t.partial) return 'Partly mapped';
  return t.sections === 1 ? 'One line' : `${t.sections} sections`;
}

function builtOn(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export default async function TreksPage({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const { sort } = await searchParams;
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
          and take with you. The lines come from OpenStreetMap, drawn by volunteers.
        </p>
        <p className="trek-note">
          This list is what OpenStreetMap has mapped as named routes, so it is not every trek in Nepal.
          Poon Hill and Upper Mustang, among others, are not in it yet. Each page says how complete its line is.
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
                    <td><Link href={`/treks/${t.slug}`}>{t.name}</Link></td>
                    <td className="num">{t.lengthKm} km</td>
                    <td className="num">{t.highM == null ? '—' : `${t.highM.toLocaleString('en-US')} m`}</td>
                    <td className="hide-narrow">{mappedAs(t)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}

        <p className="trek-source">
          Trek lines © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap</a> contributors,
          Open Database License. Heights from Mapzen/AWS terrain tiles. Data as of {builtOn(TREKS_BUILT)}.
          A trek spanning several provinces is listed under the first one its line reaches.
          See them all on <Link href="/map#o=provinces,treks">the map</Link>.
        </p>
      </div>
    </main>
  );
}
