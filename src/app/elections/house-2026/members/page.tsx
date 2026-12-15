import type { Metadata } from 'next';
import Link from 'next/link';
import { ELECTIONS_NOTE, EC_RESULTS, HOR_ELECTION, PROVINCES } from '@/lib/elections';
import { PARTY_LIST_SOURCE, districtsOf, filterHouse, houseRows, partyCounts, readFilter } from '@/lib/elections/lists';
import { OFFICES_NOTE } from '@/lib/offices/rules';
import { NameLink, TableFrame, bodyRow, fmt, headRow, td, tdR, th, thR } from '@/components/elections/tables';
import { ListFilterForm, SortLink, queryString } from '@/components/elections/list-filter';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/elections/house-2026/members' },
  title: 'Members of the House of Representatives Elected in 2026: Full List',
  description: 'All 275 members of Nepal’s House of Representatives elected on 5 March 2026: the 165 elected in the constituencies and the 110 from the parties’ lists, by party, province and district, with a CSV to download.',
};

const ACTION = '/elections/house-2026/members';
type Query = Record<string, string | string[] | undefined>;

export default async function HouseMembersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const raw = await searchParams;
  const f = readFilter((k) => { const v = raw[k]; return Array.isArray(v) ? v[0] : v; });
  const all = houseRows();
  const rows = filterHouse(all, f);
  const query = { q: f.q, party: f.party, province: f.province, district: f.district, kind: f.kind, sort: f.sort };
  const qs = queryString({ ...query, sort: undefined });

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/elections">Elections</Link> · <Link href="/elections/house-2026">House of Representatives, 2026</Link></div>
        <h1 className="page-hero-title">Members of the House elected in 2026</h1>
        <p className="page-hero-sub">All 275: the 165 elected in the constituencies on {HOR_ELECTION.date}, and the 110 elected from the parties&rsquo; lists.</p>
      </div>

      <div className="page-shell pb-24 space-y-6">
        <ListFilterForm
          action={ACTION} q={f.q} placeholder="Name, constituency or district" shown={rows.length} total={all.length}
          csv={`/api/elections/elected?list=house${qs ? `&${qs}` : ''}`}
          choices={[
            { name: 'party', label: 'Party', value: f.party, options: partyCounts(all).map((p) => ({ value: p.party, label: `${p.party} (${p.n})` })) },
            { name: 'kind', label: 'Elected', value: f.kind, options: [{ value: 'constituency', label: 'In a constituency' }, { value: 'party-list', label: 'From a party list' }] },
            { name: 'province', label: 'Province', value: f.province, options: PROVINCES.map((p) => ({ value: p, label: p })) },
            { name: 'district', label: 'District', value: f.district, options: districtsOf(all, f.province).map((d) => ({ value: d, label: d })) },
          ]}
        />
        <p className="t-meta">
          Sort by: <SortLink action={ACTION} query={query} sort="place" current={f.sort}>place</SortLink>
          {' · '}<SortLink action={ACTION} query={query} sort="name" current={f.sort}>name</SortLink>
          {' · '}<SortLink action={ACTION} query={query} sort="party" current={f.sort}>party</SortLink>
          {' · '}<SortLink action={ACTION} query={query} sort="votes" current={f.sort}>votes</SortLink>
        </p>

        {rows.length ? (
          <TableFrame label="Members of the House elected in 2026" wide={720}>
            <thead>
              <tr className={headRow}>
                <th scope="col" className={th}>Member</th>
                <th scope="col" className={th}>Party</th>
                <th scope="col" className={th}>Constituency</th>
                <th scope="col" className={th}>Province</th>
                <th scope="col" className={thR}>Votes</th>
                <th scope="col" className={thR}>Ahead by</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.kind}-${r.seat?.href ?? r.ne}`} className={bodyRow}>
                  <th scope="row" className={`${td} font-normal`}>
                    <NameLink href={r.href}>{r.name}</NameLink>
                    <span lang="ne" className="block text-xs text-[var(--ink-500)]">{r.ne}</span>
                  </th>
                  <td className={td}>{r.party}</td>
                  <td className={`${td} whitespace-nowrap`}>
                    {r.seat ? <NameLink href={r.seat.href}>{r.seat.name}</NameLink> : <span className="text-[var(--ink-500)]">Party list</span>}
                    {r.office && <Link href={r.office} className="block text-xs text-[var(--ink-500)] underline underline-offset-2">the seat now</Link>}
                  </td>
                  <td className={td}>{r.province ?? '–'}</td>
                  <td className={tdR}>{fmt(r.votes)}</td>
                  <td className={tdR}>{fmt(r.margin)}</td>
                </tr>
              ))}
            </tbody>
          </TableFrame>
        ) : (
          <p className="text-sm">No member matches. <a href={ACTION} className="underline underline-offset-4">Show everyone</a>.</p>
        )}

        <div className="t-meta max-w-3xl space-y-2">
          <p>{OFFICES_NOTE} Each constituency&rsquo;s &ldquo;the seat now&rdquo; page shows any change recorded since.</p>
          <p>
            Constituency members: {ELECTIONS_NOTE} Source: <a href={EC_RESULTS} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Election Commission of Nepal</a>.
            {' '}Party-list members: the <a href={PARTY_LIST_SOURCE.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Federal Parliament Secretariat&rsquo;s list of members</a>, in Parliament&rsquo;s own spelling, as of {PARTY_LIST_SOURCE.asOf}; the Election Commission&rsquo;s notice gives seats, not names. Parliament does not give their provinces.
          </p>
        </div>
      </div>
    </main>
  );
}
