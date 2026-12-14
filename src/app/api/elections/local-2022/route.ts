import { NextResponse } from 'next/server';
import { ELECTIONS_NOTE, EC_RESULTS, LOCAL, LOCAL_ELECTION } from '@/lib/elections';

// The 2022 local elections: each local level's heads. Each local level's full results, ward chairs included, are at
// /data/elections/local2022/<slug>.json.
export async function GET() {
  return NextResponse.json({
    election: LOCAL_ELECTION, source: { name: 'Election Commission of Nepal', url: EC_RESULTS }, note: ELECTIONS_NOTE,
    localLevels: LOCAL.levels.map((l) => ({ ...l, resultsFile: `https://onnepal.com/data/elections/local2022/${l.slug}.json` })),
  }, { headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400', 'Access-Control-Allow-Origin': '*' } });
}
