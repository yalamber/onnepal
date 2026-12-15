import type { Metadata } from 'next';
import Link from 'next/link';
import { ELECTIONS_NOTE, EC_RESULTS, LOCAL_ELECTION, PROVINCES } from '@/lib/elections';
import { districtsOf, filterLocal, localRows, partyCounts, readFilter } from '@/lib/elections/lists';
import { OFFICES_NOTE } from '@/lib/offices/rules';
import { NameLink, TableFrame, bodyRow, fmt, headRow, td, tdR, th, thR } from '@/components/elections/tables';
import { ListFilterForm, SortLink, queryString } from '@/components/elections/list-filter';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/elections/local-2022/mayors-and-chairs' },
  title: 'Mayors, Deputy Mayors, Chairs and Vice Chairs Elected in 2022: Full List',
  description: 'Every mayor, deputy mayor, chair and vice chair elected in Nepal’s 753 local levels on 13 May 2022, by party, province and district, with a CSV to download.',
};

const ACTION = '/elections/local-2022/mayors-and-chairs';
type Query = Record<string, string | string[] | undefined>;

const POSTS = [
  { value: 'heads', label: 'Mayors and chairs' },
  { value: 'deputies', label: 'Deputy mayors and vice chairs' },
  { value: 'Mayor', label: 'Mayors' },
  { value: 'Deputy mayor', label: 'Deputy mayors' },
  { value: 'Chair', label: 'Chairs' },
  { value: 'Vice chair', label: 'Vice chairs' },
];

export default async function LocalHeadsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const raw = await searchParams;
  const f = readFilter((k) => { const v = raw[k]; return Array.isArray(v) ? v[0] : v; });
  const all = localRows();
  const rows = filterLocal(all, f);
  const query = { q: f.q, post: f.post, party: f.party, province: f.province, district: f.district, sort: f.sort };
  const qs = queryString({ ...query, sort: undefined });

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/elections">Elections</Link> · <Link href="/elections/local-2022">Local elections, 2022</Link></div>
        <h1 className="page-hero-title">Mayors and chairs elected in 2022</h1>
        <p className="page-hero-sub">The mayor and deputy mayor, or chair and vice chair, of each of the 753 local levels, elected on {LOCAL_ELECTION.date}. Ward chairs are on each local level&rsquo;s page.</p>
      </div>

      <div className="page-shell pb-24 space-y-6">
        <ListFilterForm
          action={ACTION} q={f.q} placeholder="Name, local level or district" shown={rows.length} total={all.length}
          csv={`/api/elections/elected?list=local${qs ? `&${qs}` : ''}`}
          choices={[
            { name: 'post', label: 'Post', value: f.post, options: POSTS },
            { name: 'party', label: 'Party', value: f.party, options: partyCounts(all).map((p) => ({ value: p.party, label: `${p.party} (${p.n})` })) },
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
          <TableFrame label="Mayors, deputy mayors, chairs and vice chairs elected in 2022" wide={760}>
            <thead>
              <tr className={headRow}>
                <th scope="col" className={th}>Name</th>
                <th scope="col" className={th}>Post</th>
                <th scope="col" className={th}>Local level</th>
                <th scope="col" className={th}>District</th>
                <th scope="col" className={th}>Party</th>
                <th scope="col" className={thR}>Votes</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.office} className={bodyRow}>
                  <th scope="row" className={`${td} font-normal`}>
                    <NameLink href={r.href}>{r.name}</NameLink>
                    <span lang="ne" className="block text-xs text-[var(--ink-500)]">{r.ne}</span>
                  </th>
                  <td className={td}>
                    {r.post}
                    <Link href={r.office} className="block text-xs text-[var(--ink-500)] underline underline-offset-2">the office now</Link>
                  </td>
                  <td className={td}><NameLink href={r.level.href}>{r.level.name}</NameLink> <span className="text-xs text-[var(--ink-500)]">{r.level.type}</span></td>
                  <td className={td}>{r.district}<span className="block text-xs text-[var(--ink-500)]">{r.province}</span></td>
                  <td className={td}>{r.party}</td>
                  <td className={tdR}>{r.unopposed ? 'unopposed' : fmt(r.votes)}</td>
                </tr>
              ))}
            </tbody>
          </TableFrame>
        ) : (
          <p className="text-sm">No one matches. <a href={ACTION} className="underline underline-offset-4">Show everyone</a>.</p>
        )}

        <div className="t-meta max-w-3xl space-y-2">
          <p>{OFFICES_NOTE} Each &ldquo;the office now&rdquo; page shows any change recorded since.</p>
          <p>{ELECTIONS_NOTE} Source: <a href={EC_RESULTS} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Election Commission of Nepal</a>.</p>
        </div>
      </div>
    </main>
  );
}
