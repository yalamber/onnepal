import { NextRequest, NextResponse } from 'next/server';
import { NAMES_LICENCE, NAME_SOURCES, gazetteer, searchNames, type NameEntry } from '@/lib/gazetteer';
import { csvCell } from '@/lib/data-join';

// Public, read-only: the names of places in Nepal the site holds.
//   /api/names?q=chitwan          the places a name may mean, best first (JSON)
//   /api/names                    every place (JSON)
//   /api/names?format=csv         every place, as a table

const HEADERS = { 'Cache-Control': 'public, max-age=3600, s-maxage=86400', 'Access-Control-Allow-Origin': '*' };

const row = (e: NameEntry) => ({
  kind: e.kind, name: e.name, nepali: e.ne, other_spellings: e.also, detail: e.detail ?? null,
  district: e.district ?? null, province: e.province ?? null, wikidata: e.wikidata ?? null,
  lat: e.lat ?? null, lon: e.lon ?? null, page: e.page ? `https://onnepal.com${e.page}` : null,
});

export function GET(request: NextRequest) {
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') ?? '').slice(0, 100);
  const all = gazetteer();
  if (url.searchParams.get('format') === 'csv') {
    const cols = ['kind', 'name', 'nepali', 'other_spellings', 'detail', 'district', 'province', 'wikidata', 'lat', 'lon', 'page'] as const;
    const lines = [
      ['about', 'Names of places in Nepal, from OnNepal (https://onnepal.com/names)'],
      ['sources', NAME_SOURCES],
      ['bear in mind', 'Several names in a cell are separated by " | ". Local levels have no Nepali names here; the site does not hold them.'],
      ['boundary licence', `${NAMES_LICENCE.boundaries}. ${NAMES_LICENCE.notice.replace(/\n+/g, ' ')}`],
      [],
      [...cols],
      ...all.map((e) => { const r = row(e); return cols.map((c) => { const v = r[c]; return Array.isArray(v) ? v.join(' | ') : v ?? ''; }); }),
    ];
    return new NextResponse(`﻿${lines.map((l) => l.map((c) => csvCell(c as string | number)).join(',')).join('\r\n')}\r\n`, {
      headers: { ...HEADERS, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="nepal-place-names.csv"' },
    });
  }
  return NextResponse.json({
    sources: NAME_SOURCES,
    licence: NAMES_LICENCE,
    note: 'Names compare with case, spaces, punctuation and "district" set aside, and Nepali nasals written one way. Local levels have no Nepali names here.',
    ...(q ? { q, results: searchNames(q, all).map((h) => ({ matched_by: h.how, ...row(h.entry) })) } : { count: all.length, places: all.map(row) }),
  }, { headers: HEADERS });
}
