import type { Metadata } from 'next';
import { NOT_LISTED } from '@/lib/not-listed';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ELECTIONS_NOTE, EC_RESULTS, HOR_ELECTION, constituenciesIn, constituencyBySlug, horCandidateHref, pct } from '@/lib/elections';
import { readConstituency } from '@/lib/elections/files';
import { districtSlug } from '@/lib/districts/rules';
import { NameLink, PartyName, TableFrame, bodyRow, fmt, headRow, td, tdR, th, thR } from '@/components/elections/tables';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = constituencyBySlug((await params).slug);
  if (!c) return { title: 'Constituency not found', robots: { index: false } };
  return {
    alternates: { canonical: `https://onnepal.com/elections/house-2026/${c.slug}` },
    robots: NOT_LISTED,
    title: `${c.nameEn} Election Result 2026 (House of Representatives)`,
    description: `Every candidate in ${c.nameEn} (${c.nameNe}), ${c.district} district, at the House of Representatives election of ${HOR_ELECTION.date}: votes and party${c.winner ? `; ${c.winner.latin} of ${c.winner.partyEn} won` : ''}.`,
  };
}

export default async function ConstituencyPage({ params }: Props) {
  const c = constituencyBySlug((await params).slug);
  if (!c) notFound();
  const file = await readConstituency(c.slug);
  const others = constituenciesIn(c.district).filter((x) => x.slug !== c.slug);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/elections/house-2026">House of Representatives 2026</Link> · {c.province} Province</div>
        <h1 className="page-hero-title">{c.nameEn} <span lang="ne" className="t-meta" style={{ fontSize: 18 }}>{c.nameNe}</span></h1>
        {c.winner && (
          <p className="page-hero-sub">
            <NameLink href={horCandidateHref(c.winner.id, c.winner.latin)}>{c.winner.latin}</NameLink> of {c.winner.partyEn} won with {fmt(c.winner.votes)} votes, {fmt(c.winner.margin)} ahead of the next candidate.{' '}
            <Link href={`/offices/house-${c.slug}`} className="underline underline-offset-4">Who holds the seat</Link>
          </p>
        )}
      </div>

      <div className="page-shell pb-24 space-y-10">
        <section>
          <h2 className="t-display mb-4" style={{ fontSize: 24 }}>All {c.candidates} candidates</h2>
          {file ? (
            <TableFrame label={`Candidates in ${c.nameEn}`} wide={640}>
              <thead>
                <tr className={headRow}>
                  <th scope="col" className={th}>Candidate</th>
                  <th scope="col" className={th}>Party</th>
                  <th scope="col" className={thR}>Votes</th>
                  <th scope="col" className={thR}>Share</th>
                </tr>
              </thead>
              <tbody>
                {file.candidates.map((x) => (
                  <tr key={x.id} className={bodyRow}>
                    <th scope="row" className={`${td} font-normal`}>
                      <NameLink href={horCandidateHref(x.id, x.latin)}>{x.latin}</NameLink>
                      {x.elected && <span className="ml-2 pill" style={{ fontSize: 11 }}>Elected</span>}
                      <span lang="ne" className="block text-xs text-[var(--ink-500)]">{x.ne}</span>
                    </th>
                    <td className={td}><PartyName en={x.partyEn} ne={x.partyNe} romanised={x.partyRomanised} /></td>
                    <td className={tdR}>{fmt(x.votes)}</td>
                    <td className={tdR}>{pct(x.votes, file.validVotes)}</td>
                  </tr>
                ))}
              </tbody>
            </TableFrame>
          ) : (
            <p className="text-sm text-[var(--ink-700)]">The list of candidates could not be loaded just now. Try again in a moment.</p>
          )}
          <p className="t-meta mt-2">Shares are of the {fmt(c.validVotes)} votes the candidates received between them (the Commission does not publish invalid votes by constituency).</p>
        </section>

        <section>
          <p className="text-sm">
            <Link href={`/district/${districtSlug(c.district)}`} className="underline underline-offset-4">{c.district} district</Link>
            {others.length > 0 && <> · Its other constituencies: {others.map((o, i) => <span key={o.slug}>{i > 0 ? ', ' : ''}<Link href={`/elections/house-2026/${o.slug}`} className="underline underline-offset-4">{o.nameEn}</Link></span>)}</>}
          </p>
        </section>

        <p className="t-meta max-w-3xl">
          {ELECTIONS_NOTE} Source: <a href={EC_RESULTS} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Election Commission of Nepal</a>.
        </p>
      </div>
    </main>
  );
}
