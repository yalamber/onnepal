import type { Metadata } from 'next';
import Link from 'next/link';
import { CoordsToPlaces, type CoordsExample } from '@/components/data-join/coords-to-places';
import { NEAR_BOUNDARY_M } from '@/lib/coords';
import { ToolsFrame } from '@/components/tools/tools-frame';

export const metadata: Metadata = {
  title: 'Coordinates to Places in Nepal: Province, District, Local Level for GPS Points',
  description:
    'Paste or upload GPS points and get each one’s province, district and local level (municipality or rural municipality), how far it is from a boundary, the nearest town and, if you want, its height. Runs in your browser: your points are never uploaded.',
  alternates: { canonical: 'https://onnepal.com/coordinates-to-places' },
};

/** Known places, and two that show what the checks say: one across the border, one written the wrong way round. */
const EXAMPLE: CoordsExample = {
  csv: [
    'Site,Latitude,Longitude',
    'Kathmandu Durbar Square,27.7045,85.3073',
    'Pokhara Lakeside,28.2096,83.9586',
    'Namche Bazaar,27.8069,86.7140',
    'Janaki Mandir,26.7307,85.9255',
    'Maya Devi Temple,27.4694,83.2759',
    'Raxaul (India),26.9800,84.8500',
    'Written the wrong way round,85.3240,27.7172',
  ].join('\n'),
};

export default function CoordinatesToPlacesPage() {
  return (
    <main>
      <ToolsFrame path="/coordinates-to-places">
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> For researchers · स्थान पत्ता</div>
        <h1 className="page-hero-title">Coordinates <em>to places.</em></h1>
        <p className="page-hero-sub">
          GPS points from a survey, a list of schools or health posts: each gets its province, district and local level,
          how far it is from a boundary, and the nearest town, ready to download beside your own columns.
        </p>
      </div>
      <div className="page-shell pb-24">
        <CoordsToPlaces example={EXAMPLE} />
        <section className="mt-12 max-w-3xl text-[0.95rem] text-[var(--ink-600)] grid gap-3" aria-labelledby="ctp-about">
          <h2 id="ctp-about" className="t-display text-xl text-[var(--ink-900)]">What the answers rest on</h2>
          <p>
            The boundaries of Nepal&rsquo;s 753 local levels are Open Knowledge Nepal&rsquo;s (MIT licence), after the Survey
            Department, on the official 2020 map. They are simplified here to about 30 metres so that the whole country
            loads in a browser: a point within {NEAR_BOUNDARY_M} metres of a boundary is marked to be checked against the official map.
            Two cases are named apart. A point in an area the boundary data leaves out (Lumbini&rsquo;s sacred garden is
            one) is said to be inside its surrounding local level&rsquo;s outline. A point on no local level within two
            kilometres of one is checked against Nepal&rsquo;s own outline: inside it, the point is in a sliver between two simplified outlines and the nearest local level is given, to check; outside it, the point is outside Nepal.
          </p>
          <p>
            &ldquo;Nearest town&rdquo; is the nearest of the towns we have a page for, in a straight line, not by road. Heights,
            when asked for, are from the Mapzen terrain tiles on Amazon&rsquo;s open data registry, about 30 metres across,
            read where the point falls: on steep ground a height can be off by a hundred metres or more (Namche Bazaar reads
            about 180 m too high). See <Link href="/districts">the districts</Link> and <Link href="/data/sources">our sources</Link>;
            for a table of figures by district, <Link href="/map-your-data">put your own data on the map</Link>.
          </p>
        </section>
      </div>
    </ToolsFrame>
    </main>
  );
}
