import { NextResponse } from 'next/server';
import { EC_RESULTS } from '@/lib/elections';
import { toCsv } from '@/lib/data-csv';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { approvedChangesByOffice } from '@/lib/db/queries/office-changes';
import { CHANGES_NOTE } from '@/lib/offices/changes';
import { OFFICES_NOTE, allOffices, currentTerm, officeTimeline, type Office, type Term } from '@/lib/offices';

// Ten minutes: a recorded change reaches the download soon after.
const HEADERS = { 'Cache-Control': 'public, max-age=600, s-maxage=600', 'Access-Control-Allow-Origin': '*' };

// Every office the site has a page for and who holds it as recorded: ?format=csv for a spreadsheet.
export async function GET(req: Request) {
  try {
    return await respond(req);
  } catch (error) {
    console.error('[api/offices] GET failed', error);
    return NextResponse.json({ error: 'The list could not be made just now. Try again in a moment.' }, { status: 503 });
  }
}

async function respond(req: Request) {
  const csv = new URL(req.url).searchParams.get('format') === 'csv';
  const offices = allOffices();
  const [terms, changes] = await Promise.all([Promise.all(offices.map((o) => currentTerm(o))), approvedChangesByOffice(getDb(getD1Database()))]);
  if (terms.includes('gone')) return NextResponse.json({ error: 'The ward chairs could not be read just now. Try again in a moment.' }, { status: 503 });
  const rows = offices.map((o, i) => row(o, terms[i] as Term | null, changes.get(o.slug) ?? []));

  if (csv) {
    const columns = Object.keys(rows[0]);
    const body = toCsv({ key: 'offices', title: 'Offices', columns, rows: rows.map((r) => columns.map((c) => r[c as keyof typeof r])) }, [
      ['Source', 'Election Commission of Nepal, results of the House of Representatives election of 5 March 2026 and the local elections of 13 May 2022; later changes as recorded by OnNepal, each with its source on the office page'],
      ['Source address', EC_RESULTS],
      ['Compiled by', 'OnNepal, https://onnepal.com/offices'],
      ['Elected holders', OFFICES_NOTE],
      ['Changes', CHANGES_NOTE],
      ['Names', 'The Commission gives 2026 names in Nepali only: elected_en is then OnNepal’s spelling (elected_en_by_onnepal = yes).'],
    ]);
    return new Response(body, { headers: { ...HEADERS, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="onnepal-offices.csv"' } });
  }
  return NextResponse.json({ source: { name: 'Election Commission of Nepal', url: EC_RESULTS }, note: OFFICES_NOTE, changes: CHANGES_NOTE, offices: rows }, { headers: HEADERS });
}

function row(o: Office, t: Term | null, list: Parameters<typeof officeTimeline>[1]) {
  const line = officeTimeline(t, list);
  const now = line.current;
  return {
    office: o.title,
    office_ne: o.titleNe,
    office_url: `https://onnepal.com${o.href}`,
    tier: o.tier,
    place: o.place.name,
    district: o.place.district ?? '',
    province: o.place.province ?? '',
    holder_en: now?.name ?? '',
    holder_ne: now?.nameNe ?? '',
    holder_party: now?.party ?? '',
    holder_how: now?.how ?? '',
    holder_since: now?.from ?? '',
    changes_recorded: list.length - line.unplaced.length,
    elected_en: t?.person.name ?? '',
    elected_ne: t?.person.nameNe ?? '',
    elected_en_by_onnepal: t ? (t.person.latinByOnNepal ? 'yes' : 'no') : '',
    elected_party: t?.partyEn ?? '',
    elected_on: t?.from ?? '',
    votes: t?.votes ?? null,
    ec_candidate_id: t?.person.id ?? null,
    elected_profile_url: t ? `https://onnepal.com${t.person.href}` : '',
  };
}
