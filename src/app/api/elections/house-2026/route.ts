import { NextResponse } from 'next/server';
import { ELECTIONS_NOTE, EC_RESULTS, HOR, HOR_ELECTION, PR_NOTE } from '@/lib/elections';

// The 2026 House of Representatives election: parties, seats and each constituency's winner. Each constituency's
// full list of candidates is at /data/elections/hor2026/<slug>.json.
export async function GET() {
  return NextResponse.json({
    election: HOR_ELECTION, source: { name: 'Election Commission of Nepal', url: EC_RESULTS }, note: ELECTIONS_NOTE, prNote: PR_NOTE,
    validPartyVotes: HOR.validVotesPr, partyVotesCast: HOR.votesCastPr, parties: HOR.parties,
    constituencies: HOR.constituencies.map((c) => ({ ...c, candidatesFile: `https://onnepal.com/data/elections/hor2026/${c.slug}.json` })),
  }, { headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400', 'Access-Control-Allow-Origin': '*' } });
}
