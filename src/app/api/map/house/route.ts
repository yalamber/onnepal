import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { HOR } from '@/lib/elections';
import { approvedChangesByOffice } from '@/lib/db/queries/office-changes';
import { currentTerm, electedEntry, houseOfficeFor } from '@/lib/offices';
import { timeline } from '@/lib/offices/changes';
import { NONE, partyGroup, type HouseEnvelope, type HouseMember } from '@/lib/map/elected';

/** Who holds each constituency seat as recorded, for the map's House layer. Five minutes in caches. */
export async function GET() {
  try {
    const changes = await approvedChangesByOffice(getDb(getD1Database()));
    const members: Record<string, HouseMember | null> = {};
    const counts: Record<string, number> = {};
    for (const c of HOR.constituencies) {
      const o = houseOfficeFor(c);
      const t = await currentTerm(o);
      const line = timeline(t && t !== 'gone' ? electedEntry(t) : null, changes.get(o.slug) ?? []);
      const now = line.current;
      const group = now ? partyGroup(now.party) : NONE.key;
      counts[group] = (counts[group] ?? 0) + 1;
      members[c.slug] = now ? { name: now.name, party: now.party, group, href: now.href, how: now.how, changed: line.changed } : null;
    }
    const body: HouseEnvelope = { asOf: new Date().toISOString(), source: 'Election Commission of Nepal, House of Representatives election of 5 March 2026; later changes as recorded on OnNepal', members, counts };
    return NextResponse.json(body, { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' } });
  } catch (error) {
    console.error('[api/map/house] failed', error);
    return NextResponse.json({ error: 'Try again in a moment.' }, { status: 503 });
  }
}
