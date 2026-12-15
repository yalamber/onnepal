import { NextResponse } from 'next/server';
import { EC_RESULTS, PA, PA_ELECTION, PA_NOTE, PA_SEATS } from '@/lib/elections';

// The 2022 provincial assembly elections: the 330 directly elected seats and each one's winner. Each
// constituency's full list of candidates is at /data/elections/pa2022/<slug>.json.
export async function GET() {
  return NextResponse.json({
    election: PA_ELECTION, source: { name: 'Election Commission of Nepal', url: EC_RESULTS }, note: PA_NOTE, seats: PA_SEATS,
    namesNote: 'Latin spellings of names are OnNepal’s; the Commission gives them in Nepali only.',
    constituencies: PA.constituencies.map((c) => ({ ...c, candidatesFile: `https://onnepal.com/data/elections/pa2022/${c.slug}.json` })),
  }, { headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400', 'Access-Control-Allow-Origin': '*' } });
}
