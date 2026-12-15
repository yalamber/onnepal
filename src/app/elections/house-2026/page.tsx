import type { Metadata } from 'next';
import Link from 'next/link';
import { ELECTIONS_NOTE, EC_RESULTS, HOR, HOR_ELECTION, PROVINCES, PR_NOTE, horCandidateHref, pct } from '@/lib/elections';
import { NameLink, PartyName, TableFrame, bodyRow, fmt, headRow, td, tdR, th, thR } from '@/components/elections/tables';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/elections/house-2026' },
  title: 'House of Representatives Election 2026: Results by Party and Constituency',
  description: 'Nepal’s House of Representatives election of 5 March 2026 (21 Falgun 2082): seats and party votes for every party, and the winner of each of the 165 constituencies, from the Election Commission.',
};

export default function House2026Page() {
  const seated = HOR.parties.filter((p) => p.prSeats + p.fptpSeats > 0);
  const valid = HOR.validVotesPr ?? HOR.parties.reduce((s, p) => s + p.prVotes, 0);
  const winner = seated[0];

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/elections">Elections</Link> · {HOR_ELECTION.date}</div>
        <h1 className="page-hero-title">House of Representatives, 2026</h1>
        <p className="page-hero-sub">
          {winner.en} won {winner.prSeats + winner.fptpSeats} of the 275 seats: {winner.fptpSeats} of the 165 constituencies and {winner.prSeats} of the 110 seats shared by party vote.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12">
        <p className="text-sm"><Link href="/elections/house-2026/members" className="underline underline-offset-4">All 275 members in one list</Link>, to narrow by party, province or district and download as CSV.</p>
        <section>
          <h2 className="t-display mb-4" style={{ fontSize: 24 }}>Seats by party</h2>
          <TableFrame label="Seats by party">
            <thead>
              <tr className={headRow}>
                <th scope="col" className={th}>Party</th>
                <th scope="col" className={thR}>Constituencies</th>
                <th scope="col" className={thR}>Party-list seats</th>
                <th scope="col" className={thR}>Seats</th>
                <th scope="col" className={thR}>Party vote</th>
              </tr>
            </thead>
            <tbody>
              {seated.map((p) => (
                <tr key={p.ne} className={bodyRow}>
                  <th scope="row" className={`${td} font-normal`}><PartyName en={p.en} ne={p.ne} romanised={p.romanised} /></th>
                  <td className={tdR}>{p.fptpSeats}</td>
                  <td className={tdR}>{p.prSeats}</td>
                  <td className={`${tdR} font-medium`}>{p.prSeats + p.fptpSeats}</td>
                  <td className={tdR}>{p.prVotes ? `${fmt(p.prVotes)} (${pct(p.prVotes, valid)})` : '–'}</td>
                </tr>
              ))}
            </tbody>
          </TableFrame>
          <p className="t-meta mt-2">{PR_NOTE} {fmt(valid)} valid party votes{HOR.votesCastPr ? ` of ${fmt(HOR.votesCastPr)} cast` : ''}. {HOR.parties.length - seated.length} other parties won no seat; every party&rsquo;s vote is in the JSON.</p>
        </section>

        {PROVINCES.map((prov) => {
          const list = HOR.constituencies.filter((c) => c.province === prov);
          return (
            <section key={prov}>
              <h2 className="t-display mb-4" style={{ fontSize: 22 }}>{prov} Province <span className="t-meta">{list.length} constituencies</span></h2>
              <TableFrame label={`Constituencies of ${prov} Province`} wide={620}>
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
                      <th scope="row" className={`${td} font-normal whitespace-nowrap`}><NameLink href={`/elections/house-2026/${c.slug}`}>{c.nameEn}</NameLink></th>
                      <td className={td}>{c.winner ? <NameLink href={horCandidateHref(c.winner.id, c.winner.latin)}>{c.winner.latin}</NameLink> : '–'}{c.winner && <span lang="ne" className="block text-xs text-[var(--ink-500)]">{c.winner.ne}</span>}</td>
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
          {ELECTIONS_NOTE} Source: <a href={EC_RESULTS} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Election Commission of Nepal</a>. JSON: <Link prefetch={false} href="/api/elections/house-2026" className="underline underline-offset-4">/api/elections/house-2026</Link>
        </p>
      </div>
    </main>
  );
}
