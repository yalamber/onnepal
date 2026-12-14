import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { LOCAL } from '@/lib/elections';
import { approvedChangesByOffice } from '@/lib/db/queries/office-changes';
import { currentTerm, electedEntry, headOffice } from '@/lib/offices';
import { timeline } from '@/lib/offices/changes';
import { NONE, levelKey, partyGroup, type ElectedEnvelope, type ElectedLevel, type Person } from '@/lib/map/elected';

/**
 * Who heads each local level as recorded, for the map's "Elected" layer: the 2022 result with any approved change
 * applied. Five minutes in caches, so a recorded change reaches the map soon after.
 */
export async function GET() {
  try {
    const changes = await approvedChangesByOffice(getDb(getD1Database()));
    const levels: Record<string, ElectedLevel> = {};
    const counts: Record<string, number> = {};
    for (const l of LOCAL.levels) {
      const head = l.heads.find((h) => h.post === 'Mayor' || h.post === 'Chair');
      const deputy = l.heads.find((h) => h.post === 'Deputy mayor' || h.post === 'Vice chair');
      if (!head || !deputy) continue;
      const now = async (post: string) => {
        const o = headOffice(l, post)!;
        const t = await currentTerm(o);
        const list = changes.get(o.slug) ?? [];
        const line = timeline(t && t !== 'gone' ? electedEntry(t) : null, list);
        const c = line.current;
        const person: Person | null = c ? { name: c.name, party: c.party, href: c.href, how: c.how } : null;
        return { o, person, changed: line.changed };
      };
      const [h, d] = await Promise.all([now(head.post), now(deputy.post)]);
      const group = h.person ? partyGroup(h.person.party) : NONE.key;
      counts[group] = (counts[group] ?? 0) + 1;
      levels[levelKey(l.district, l.boundaryName ?? l.name)] = {
        title: `${l.name} ${l.type}`, group, head: h.person, headPost: head.post, deputy: d.person, deputyPost: deputy.post,
        headOffice: h.o.slug, deputyOffice: d.o.slug, changed: h.changed || d.changed,
      };
    }
    const body: ElectedEnvelope = { asOf: new Date().toISOString(), source: 'Election Commission of Nepal, local elections of 13 May 2022; later changes as recorded on OnNepal', levels, counts };
    return NextResponse.json(body, { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' } });
  } catch (error) {
    console.error('[api/map/elected] failed', error);
    return NextResponse.json({ error: 'Try again in a moment.' }, { status: 503 });
  }
}
