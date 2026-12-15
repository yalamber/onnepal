import type { Metadata } from 'next';
import Link from 'next/link';
import { EC_RESULTS, PA, PA_ELECTION, PA_NOTE, PA_SEATS, PROVINCES } from '@/lib/elections';
import { NameLink, PartyName, TableFrame, bodyRow, fmt, headRow, td, tdR, th, thR } from '@/components/elections/tables';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/elections/provincial-2022' },
  title: 'Provincial Assembly Elections 2022: Results by Constituency',
  description: 'Nepal’s provincial assembly elections of 20 November 2022 (4 Mangsir 2079): the member elected in each of the 330 provincial constituencies of the seven provinces, with every candidate’s votes, from the Election Commission.',
};

/** Seats won directly, by party, province by province, most seats first. */
function seatsByParty() {
  const rows = new Map<string, { en: string; ne: string; romanised?: boolean; by: Record<string, number>; total: number }>();
  for (const c of PA.constituencies) {
    const w = c.winner;
    if (!w) continue;
    const r = rows.get(w.partyNe) ?? { en: w.partyEn, ne: w.partyNe, romanised: w.partyRomanised, by: {}, total: 0 };
    r.by[c.province] = (r.by[c.province] ?? 0) + 1;
    r.total += 1;
    rows.set(w.partyNe, r);
  }
  return [...rows.values()].sort((a, b) => b.total - a.total || a.en.localeCompare(b.en));
}

export default function Provincial2022Page() {
  const parties = seatsByParty();
  const first = parties[0];
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/elections">Elections</Link> · {PA_ELECTION.date}</div>
        <h1 className="page-hero-title">Provincial assemblies, 2022</h1>
        <p className="page-hero-sub">
          The members elected directly to the seven provincial assemblies: two for each House constituency, 330 in all. {first.en} won {first.total} of them.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12">
        <section>
          <h2 className="t-display mb-4" style={{ fontSize: 24 }}>Seats won directly, by party</h2>
          <TableFrame label="Seats won directly by party and province" wide={760}>
            <thead>
              <tr className={headRow}>
                <th scope="col" className={th}>Party</th>
                {PROVINCES.map((p) => <th key={p} scope="col" className={thR}>{p}</th>)}
                <th scope="col" className={thR}>All</th>
              </tr>
            </thead>
            <tbody>
              {parties.map((p) => (
                <tr key={p.ne} className={bodyRow}>
                  <th scope="row" className={`${td} font-normal`}><PartyName en={p.en} ne={p.ne} romanised={p.romanised} /></th>
                  {PROVINCES.map((prov) => <td key={prov} className={tdR}>{p.by[prov] ?? '–'}</td>)}
                  <td className={`${tdR} font-medium`}>{p.total}</td>
                </tr>
              ))}
              <tr className={bodyRow}>
                <th scope="row" className={`${td} font-medium`}>Seats elected directly</th>
                {PROVINCES.map((prov) => <td key={prov} className={`${tdR} font-medium`}>{PA_SEATS[prov].direct}</td>)}
                <td className={`${tdR} font-medium`}>330</td>
              </tr>
              <tr className={bodyRow}>
                <th scope="row" className={`${td} font-normal`}>Party-list seats (not listed here)</th>
                {PROVINCES.map((prov) => <td key={prov} className={tdR}>{PA_SEATS[prov].list}</td>)}
                <td className={tdR}>220</td>
              </tr>
            </tbody>
          </TableFrame>
          <p className="t-meta mt-2">{PA_NOTE}</p>
        </section>

        {PROVINCES.map((prov) => {
          const list = PA.constituencies.filter((c) => c.province === prov);
          return (
            <section key={prov} id={prov.toLowerCase()}>
              <h2 className="t-display mb-4" style={{ fontSize: 22 }}>{prov} Province <span className="t-meta">{list.length} constituencies</span></h2>
              <TableFrame label={`Provincial constituencies of ${prov} Province`} wide={620}>
                <thead>
                  <tr className={headRow}>
                    <th scope="col" className={th}>Constituency</th>
                    <th scope="col" className={th}>Elected</th>
                    <th scope="col" className={th}>Party</th>
                    <th scope="col" className={thR}>Votes</th>
                    <th scope="col" className={thR}>Ahead by</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((c) => (
                    <tr key={c.slug} className={bodyRow}>
                      <th scope="row" className={`${td} font-normal whitespace-nowrap`}><NameLink href={`/elections/provincial-2022/${c.slug}`}>{c.nameEn}</NameLink></th>
                      <td className={td}>{c.winner?.latin ?? '–'}{c.winner && <span lang="ne" className="block text-xs text-[var(--ink-500)]">{c.winner.ne}</span>}</td>
                      <td className={td}>{c.winner?.partyEn ?? '–'}</td>
                      <td className={tdR}>{fmt(c.winner?.votes)}</td>
                      <td className={tdR}>{fmt(c.winner?.margin)}</td>
                    </tr>
                  ))}
                </tbody>
              </TableFrame>
            </section>
          );
        })}

        <p className="t-meta max-w-3xl">
          Names are as the Commission writes them, in Nepali; their Latin spelling is OnNepal&rsquo;s and may differ from the one a member uses. A constituency is named by the House constituency it is half of, A or B (in Nepali क or ख). Ages and other details are as the Commission gives them; dates of birth, addresses and family names, which it also publishes, are not shown. Source: <a href={EC_RESULTS} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Election Commission of Nepal</a>. JSON: <Link prefetch={false} href="/api/elections/provincial-2022" className="underline underline-offset-4">/api/elections/provincial-2022</Link>
        </p>
      </div>
    </main>
  );
}
