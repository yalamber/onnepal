import type { Metadata } from 'next';
import Link from 'next/link';
import { ELECTIONS_NOTE, EC_RESULTS, LOCAL, LOCAL_ELECTION, PROVINCES, localHeadHref } from '@/lib/elections';
import { NameLink, TableFrame, bodyRow, headRow, td, th } from '@/components/elections/tables';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/elections/local-2022' },
  title: 'Local Election Results 2022: Mayors and Chairs of All 753 Local Levels',
  description: 'Who was elected mayor and deputy mayor, or chair and vice chair, in each of Nepal’s 753 local levels at the local elections of 13 May 2022, with every candidate and the ward chairs, from the Election Commission.',
};

export default function Local2022Page() {
  // Heads elected by party, counting the mayor or chair only.
  const byParty = new Map<string, number>();
  for (const l of LOCAL.levels) { const h = l.heads.find((x) => x.post === 'Mayor' || x.post === 'Chair'); if (h) byParty.set(h.partyEn, (byParty.get(h.partyEn) ?? 0) + 1); }
  const parties = [...byParty].sort((a, b) => b[1] - a[1]);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/elections">Elections</Link> · {LOCAL_ELECTION.date}</div>
        <h1 className="page-hero-title">Local elections, 2022</h1>
        <p className="page-hero-sub">Mayors and chairs of all {LOCAL.levels.length} local levels, elected on {LOCAL_ELECTION.date} ({LOCAL_ELECTION.dateBs}).</p>
      </div>

      <div className="page-shell pb-24 space-y-12">
        <p className="text-sm"><Link href="/elections/local-2022/mayors-and-chairs" className="underline underline-offset-4">Every mayor, deputy mayor, chair and vice chair in one list</Link>, to narrow by post, party, province or district and download as CSV.</p>
        <section>
          <h2 className="t-display mb-4" style={{ fontSize: 24 }}>Mayors and chairs by party</h2>
          <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-1 max-w-3xl text-sm">
            {parties.map(([p, n]) => <li key={p} className="flex justify-between border-b border-[var(--ink-100)] py-1"><span>{p}</span><strong>{n}</strong></li>)}
          </ul>
        </section>

        {PROVINCES.map((prov) => {
          const levels = LOCAL.levels.filter((l) => l.province === prov);
          const districts = [...new Set(levels.map((l) => l.district))].sort();
          return (
            <section key={prov}>
              <h2 className="t-display mb-3" style={{ fontSize: 22 }}>{prov} Province</h2>
              {districts.map((d) => (
                <details key={d} className="mb-2">
                  <summary className="cursor-pointer text-sm font-medium py-1">{d} <span className="t-meta">{levels.filter((l) => l.district === d).length} local levels</span></summary>
                  <TableFrame label={`Local levels of ${d}`} wide={600}>
                    <thead>
                      <tr className={headRow}><th scope="col" className={th}>Local level</th><th scope="col" className={th}>Mayor or chair</th><th scope="col" className={th}>Party</th></tr>
                    </thead>
                    <tbody>
                      {levels.filter((l) => l.district === d).sort((a, b) => a.name.localeCompare(b.name)).map((l) => {
                        const h = l.heads.find((x) => x.post === 'Mayor' || x.post === 'Chair');
                        return (
                          <tr key={l.slug} className={bodyRow}>
                            <th scope="row" className={`${td} font-normal`}><NameLink href={`/elections/local-2022/${l.slug}`}>{l.name}</NameLink> <span className="text-xs text-[var(--ink-500)]">{l.type}</span></th>
                            <td className={td}>{h ? <NameLink href={localHeadHref(h)}>{h.en}</NameLink> : '–'}</td>
                            <td className={td}>{h?.partyEn ?? '–'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </TableFrame>
                </details>
              ))}
            </section>
          );
        })}

        <p className="t-meta max-w-3xl">
          {ELECTIONS_NOTE} Source: <a href={EC_RESULTS} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Election Commission of Nepal</a>. JSON: <Link prefetch={false} href="/api/elections/local-2022" className="underline underline-offset-4">/api/elections/local-2022</Link>
        </p>
      </div>
    </main>
  );
}
