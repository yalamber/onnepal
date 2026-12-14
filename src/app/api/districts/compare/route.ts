import { NextResponse } from 'next/server';
import { DISTRICTS, DISTRICTS_BUILT, canonicalDistrictSlug } from '@/lib/districts';
import { COMPARE_NOTE, compareRows } from '@/lib/districts/compare';
import { compareSide } from '@/lib/districts/compare-side';
import { POPULATION_CHANGES, POPULATION_LICENCE_URL, POPULATION_YEAR } from '@/lib/population';

const SLUGS = DISTRICTS.map((d) => d.slug);

// Two districts side by side, as /districts/compare shows them (the map's "Compare" tool reads this).
// Built from tables that change only when the site is rebuilt, so cached for a day.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const a = canonicalDistrictSlug(q.get('a') ?? '', SLUGS);
  const b = canonicalDistrictSlug(q.get('b') ?? '', SLUGS);
  const A = a ? compareSide(a) : null;
  const B = b ? compareSide(b) : null;
  if (!A || !B || a === b) {
    return NextResponse.json({ error: 'Give two different districts: ?a=kaski&b=chitawan' }, { status: 400 });
  }
  return NextResponse.json({
    built: DISTRICTS_BUILT,
    a: { slug: a, name: A.facts.name },
    b: { slug: b, name: B.facts.name },
    rows: compareRows(A, B),
    note: COMPARE_NOTE,
    sources: [
      { name: `UNFPA, projection for ${POPULATION_YEAR}`, url: 'https://data.humdata.org/dataset/cod-ps-npl', licence: 'CC BY 3.0 IGO', licenceUrl: POPULATION_LICENCE_URL, changes: POPULATION_CHANGES },
      { name: 'OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0' },
      { name: 'Areas measured from district boundaries by Open Knowledge Nepal, Local Boundaries', url: 'https://github.com/openknowledgenp/localboundaries', licence: 'MIT' },
    ],
  }, {
    headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400', 'Access-Control-Allow-Origin': '*' },
  });
}
