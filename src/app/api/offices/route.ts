import { NextResponse } from 'next/server';
import { EC_RESULTS } from '@/lib/elections';
import { toCsv } from '@/lib/data-csv';
import { OFFICES_NOTE, allOffices, currentTerm, type Office, type Term } from '@/lib/offices';

const HEADERS = { 'Cache-Control': 'public, max-age=86400, s-maxage=86400', 'Access-Control-Allow-Origin': '*' };

// Every office the site holds a record for and the person elected to it: ?format=csv for a spreadsheet.
export async function GET(req: Request) {
  const csv = new URL(req.url).searchParams.get('format') === 'csv';
  const offices = allOffices();
  const terms = await Promise.all(offices.map((o) => currentTerm(o)));
  if (terms.includes('gone')) return NextResponse.json({ error: 'The ward chairs could not be read just now. Try again in a moment.' }, { status: 503 });
  const rows = offices.map((o, i) => row(o, terms[i] as Term | null));

  if (csv) {
    const columns = Object.keys(rows[0]);
    const body = toCsv({ key: 'offices', title: 'Offices', columns, rows: rows.map((r) => columns.map((c) => r[c as keyof typeof r])) }, [
      ['Source', 'Election Commission of Nepal, results of the House of Representatives election of 5 March 2026 and the local elections of 13 May 2022'],
      ['Source address', EC_RESULTS],
      ['Compiled by', 'OnNepal, https://onnepal.com/offices'],
      ['Note', OFFICES_NOTE],
      ['Names', 'The Commission gives 2026 names in Nepali only: holder_en is then OnNepal’s spelling (holder_en_by_onnepal = yes).'],
    ]);
    return new Response(body, { headers: { ...HEADERS, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="onnepal-offices.csv"' } });
  }
  return NextResponse.json({ source: { name: 'Election Commission of Nepal', url: EC_RESULTS }, note: OFFICES_NOTE, offices: rows }, { headers: HEADERS });
}

function row(o: Office, t: Term | null) {
  return {
    office: o.title,
    office_ne: o.titleNe,
    office_url: `https://onnepal.com${o.href}`,
    tier: o.tier,
    place: o.place.name,
    district: o.place.district,
    province: o.place.province,
    holder_en: t?.person.name ?? '',
    holder_ne: t?.person.nameNe ?? '',
    holder_en_by_onnepal: t ? (t.person.latinByOnNepal ? 'yes' : 'no') : '',
    party_en: t?.partyEn ?? '',
    party_ne: t?.partyNe ?? '',
    how: t?.how ?? '',
    elected_on: t?.from ?? '',
    votes: t?.votes ?? null,
    ec_candidate_id: t?.person.id ?? null,
    profile_url: t ? `https://onnepal.com${t.person.href}` : '',
  };
}
