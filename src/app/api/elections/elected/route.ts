import { EC_RESULTS, ELECTIONS_NOTE } from '@/lib/elections';
import { csvCell } from '@/lib/data-csv';
import {
  HOUSE_CSV_HEAD, LOCAL_CSV_HEAD, PARTY_LIST_SOURCE, filterHouse, filterLocal, houseCsvRow, houseRows, localCsvRow, localRows, readFilter,
} from '@/lib/elections/lists';

// The people elected, as a CSV: ?list=house (the House, 2026) or ?list=local (mayors, chairs and their deputies, 2022),
// narrowed by the same choices as the list pages (party, province, district, post, kind, q).
export async function GET(req: Request) {
  const url = new URL(req.url);
  const list = url.searchParams.get('list') === 'local' ? 'local' : 'house';
  const f = readFilter((k) => url.searchParams.get(k));
  const about: string[][] = list === 'house'
    ? [
      ['source', `Election Commission of Nepal, results of the House of Representatives election of 5 March 2026 (${EC_RESULTS}); party-list members: ${PARTY_LIST_SOURCE.source} (${PARTY_LIST_SOURCE.url}), as of ${PARTY_LIST_SOURCE.asOf}`],
      ['note', `${ELECTIONS_NOTE} The person elected may no longer hold the seat: see https://onnepal.com/offices.`],
    ]
    : [
      ['source', `Election Commission of Nepal, results of the local elections of 13 May 2022 (${EC_RESULTS})`],
      ['note', `${ELECTIONS_NOTE} The person elected may no longer hold the office: see https://onnepal.com/offices.`],
    ];
  const head = list === 'house' ? HOUSE_CSV_HEAD : LOCAL_CSV_HEAD;
  const rows = list === 'house' ? filterHouse(houseRows(), f).map(houseCsvRow) : filterLocal(localRows(), f).map(localCsvRow);
  const lines = [...about.map((r) => r.map(csvCell).join(',')), '', head.join(','), ...rows.map((r) => r.map(csvCell).join(','))];
  return new Response(`\ufeff${lines.join('\r\n')}\r\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="onnepal-elected-${list === 'house' ? 'house-2026' : 'local-2022'}.csv"`,
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
