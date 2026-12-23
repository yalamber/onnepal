import type { Metadata } from 'next';
import { NOT_LISTED } from '@/lib/not-listed';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ELECTIONS_NOTE, EC_RESULTS, LOCAL_ELECTION, localHead, localHeadHref, localLevelBySlug, localLevelsIn, pct } from '@/lib/elections';
import { readLocalLevel } from '@/lib/elections/files';
import { districtSlug } from '@/lib/districts/rules';
import { headOffice, wardChairHref } from '@/lib/offices';
import { NameLink, PartyName, TableFrame, bodyRow, fmt, headRow, td, tdR, th, thR } from '@/components/elections/tables';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = localLevelBySlug((await params).slug);
  if (!l) return { title: 'Local level not found', robots: { index: false } };
  const head = l.heads.find((h) => h.post === 'Mayor' || h.post === 'Chair');
  return {
    alternates: { canonical: `https://onnepal.com/elections/local-2022/${l.slug}` },
    robots: NOT_LISTED,
    title: `${l.name} ${l.type} Election Result 2022`,
    description: `Every candidate for ${l.heads.map((h) => h.post.toLowerCase()).join(' and ')} of ${l.name} ${l.type} (${l.nameNe}), ${l.district}, at the local elections of ${LOCAL_ELECTION.date}, and the ward chairs${head ? `; ${head.en} (${head.partyEn}) was elected ${head.post.toLowerCase()}` : ''}.`,
  };
}

export default async function LocalLevelPage({ params }: Props) {
  const l = localLevelBySlug((await params).slug);
  if (!l) notFound();
  const file = await readLocalLevel(l.slug);
  const others = localLevelsIn(l.district).filter((x) => x.slug !== l.slug);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/elections/local-2022">Local elections 2022</Link> · {l.district}</div>
        <h1 className="page-hero-title">{l.name} {l.type}</h1>
        <p className="page-hero-sub"><span lang="ne">{l.nameNe}</span>{l.boundaryName ? ` · formerly ${l.boundaryName}, the name the boundary maps still use` : ''}</p>
      </div>

      <div className="page-shell pb-24 space-y-10">
        {file ? (
          <>
            {file.posts.map((p) => {
              const total = p.candidates.reduce((s, c) => s + c.votes, 0);
              return (
                <section key={p.post}>
                  <h2 className="t-display mb-3" style={{ fontSize: 22 }}>{p.post}</h2>
                  {headOffice(l, p.post) && <p className="t-meta mb-2"><Link href={headOffice(l, p.post)!.href} className="underline underline-offset-4">Who holds the office of {p.post.toLowerCase()}</Link></p>}
                  <TableFrame label={`Candidates for ${p.post.toLowerCase()}`} wide={600}>
                    <thead>
                      <tr className={headRow}><th scope="col" className={th}>Candidate</th><th scope="col" className={th}>Party</th><th scope="col" className={thR}>Votes</th><th scope="col" className={thR}>Share</th></tr>
                    </thead>
                    <tbody>
                      {p.candidates.map((c) => (
                        <tr key={c.id} className={bodyRow}>
                          <th scope="row" className={`${td} font-normal text-left`}>
                            <NameLink href={c.elected && localHead(c.id) ? localHeadHref(c) : null}>{c.en}</NameLink>
                            {c.elected && <span className="ml-2 pill" style={{ fontSize: 11 }}>{c.unopposed ? 'Elected unopposed' : 'Elected'}</span>}
                            <span lang="ne" className="block text-xs text-[var(--ink-500)]">{c.ne}</span>
                          </th>
                          <td className={td}><PartyName en={c.partyEn} ne={c.partyNe} romanised={c.partyRomanised} /></td>
                          <td className={tdR}>{c.unopposed ? '–' : fmt(c.votes)}</td>
                          <td className={tdR}>{c.unopposed ? '–' : pct(c.votes, total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </TableFrame>
                </section>
              );
            })}
            {file.wardChairs.length > 0 && (
              <section>
                <h2 className="t-display mb-3" style={{ fontSize: 22 }}>Ward chairs</h2>
                <TableFrame label="Ward chairs elected" wide={600}>
                  <thead>
                    <tr className={headRow}><th scope="col" className={th}>Ward</th><th scope="col" className={th}>Elected</th><th scope="col" className={th}>Party</th><th scope="col" className={thR}>Votes</th><th scope="col" className={thR}>Candidates</th></tr>
                  </thead>
                  <tbody>
                    {file.wardChairs.map((w) => {
                      const win = w.candidates.find((c) => c.elected);
                      return (
                        <tr key={w.ward} className={bodyRow}>
                          <th scope="row" className={`${td} font-normal text-left`}><Link href={`/offices/${l.slug}-ward-${w.ward}`} aria-label={`Ward ${w.ward}: who holds the office`} className="underline underline-offset-4 decoration-[var(--ink-300)]">{w.ward}</Link></th>
                          <td className={td}>{win ? <NameLink href={wardChairHref(win)}>{win.en}</NameLink> : '–'}<span lang="ne" className="block text-xs text-[var(--ink-500)]">{win?.ne}</span></td>
                          <td className={td}>{win?.partyEn ?? '–'}</td>
                          <td className={tdR}>{win?.unopposed ? 'unopposed' : fmt(win?.votes)}</td>
                          <td className={tdR}>{w.candidates.length}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </TableFrame>
              </section>
            )}
          </>
        ) : (
          <p className="text-sm text-[var(--ink-700)]">The results could not be loaded just now. Try again in a moment.</p>
        )}

        <p className="text-sm">
          <Link href={`/district/${districtSlug(l.district)}`} className="underline underline-offset-4">{l.district} district</Link>
          {others.length > 0 && <> · Other local levels: {others.map((o, i) => <span key={o.slug}>{i > 0 ? ', ' : ''}<Link href={`/elections/local-2022/${o.slug}`} className="underline underline-offset-4">{o.name}</Link></span>)}</>}
        </p>
        <p className="t-meta max-w-3xl">
          {ELECTIONS_NOTE} Source: <a href={EC_RESULTS} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Election Commission of Nepal</a>.
        </p>
      </div>
    </main>
  );
}
