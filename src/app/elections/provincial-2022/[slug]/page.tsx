import type { Metadata } from 'next';
import { NOT_LISTED } from '@/lib/not-listed';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EC_RESULTS, PA_ELECTION, PA_NOTE, constituenciesIn, paConstituenciesIn, paConstituencyBySlug, pct } from '@/lib/elections';
import { readPaConstituency } from '@/lib/elections/files';
import { NameLink, PartyName, TableFrame, bodyRow, fmt, headRow, td, tdR, th, thR } from '@/components/elections/tables';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = paConstituencyBySlug((await params).slug);
  if (!c) return { title: 'Constituency not found', robots: { index: false } };
  return {
    alternates: { canonical: `https://onnepal.com/elections/provincial-2022/${c.slug}` },
    robots: NOT_LISTED,
    title: `${c.nameEn} Provincial Election Result 2022 (${c.province} Province)`,
    description: `Every candidate in ${c.nameEn} (${c.nameNe}), ${c.district} district, at the ${c.province} provincial assembly election of ${PA_ELECTION.date}: votes and party${c.winner ? `; ${c.winner.latin} of ${c.winner.partyEn} won` : ''}.`,
  };
}

export default async function PaConstituencyPage({ params }: Props) {
  const c = paConstituencyBySlug((await params).slug);
  if (!c) notFound();
  const file = await readPaConstituency(c.slug);
  const others = paConstituenciesIn(c.district).filter((x) => x.slug !== c.slug);
  // The House constituency it is half of: the boundaries were the same in 2022 and 2026.
  const house = constituenciesIn(c.district).find((h) => h.number === c.house);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/elections/provincial-2022">Provincial assemblies 2022</Link> · {c.province} Province</div>
        <h1 className="page-hero-title">{c.nameEn} <span lang="ne" className="t-meta" style={{ fontSize: 18 }}>{c.nameNe}</span></h1>
        {c.winner && (
          <p className="page-hero-sub">
            {c.winner.latin} of {c.winner.partyEn} was elected to the {c.province} provincial assembly with {fmt(c.winner.votes)} votes, {fmt(c.winner.margin)} ahead of the next candidate.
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
                      {x.latin}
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
            <Link href={`/district/${c.districtSlug}`} className="underline underline-offset-4">{c.district} district</Link>
            {' · '}<Link href={`/province/${c.province.toLowerCase()}`} className="underline underline-offset-4">{c.province} Province</Link>
            {others.length > 0 && <> · The district&rsquo;s other provincial constituencies: {others.map((o, i) => <span key={o.slug}>{i > 0 ? ', ' : ''}<NameLink href={`/elections/provincial-2022/${o.slug}`}>{o.nameEn}</NameLink></span>)}</>}
          </p>
          {house && <p className="text-sm mt-2">Half of House constituency {c.district}-{c.house}: <Link href={`/elections/house-2026/${house.slug}`} className="underline underline-offset-4">its 2026 House result</Link>.</p>}
        </section>

        <p className="t-meta max-w-3xl">
          {PA_NOTE} Names are as the Commission writes them, in Nepali; their Latin spelling is OnNepal&rsquo;s. Source: <a href={EC_RESULTS} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Election Commission of Nepal</a>.
        </p>
      </div>
    </main>
  );
}
