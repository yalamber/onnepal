import type { Metadata } from 'next';
import Link from 'next/link';
import { PROVINCES_NOTE, provinceGovs } from '@/lib/government/provinces';
import { adLabel } from '@/lib/calendar/bs';
import { TableFrame, bodyRow, headRow, td, th } from '@/components/elections/tables';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/government/provinces' },
  title: 'Chief Ministers and Provincial Ministers of Nepal',
  description: 'The chief minister and ministers of each of Nepal’s seven provinces, as each province’s Office of the Chief Minister and Council of Ministers lists them.',
};

const ROLE = { 'chief-minister': 'Chief Minister', minister: 'Minister', 'minister-of-state': 'Minister of State' } as const;
const bs = (d: string) => `${d.replace(/-/g, '/')} BS`;

export default function ProvincesGovPage() {
  const list = provinceGovs();
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/offices">Who holds office</Link> · <Link href="/government">Council of Ministers</Link></div>
        <h1 className="page-hero-title">Provincial governments</h1>
        <p className="page-hero-sub">The chief minister and ministers of each of the seven provinces, as each province&rsquo;s Office of the Chief Minister and Council of Ministers lists them.</p>
      </div>

      <div className="page-shell pb-24 space-y-10">
        <nav aria-label="Provinces" className="text-sm flex flex-wrap gap-x-4 gap-y-1">
          {list.map((p) => <a key={p.slug} href={`#${p.slug}`} className="underline underline-offset-4">{p.name}</a>)}
        </nav>

        {list.map((p) => (
          <section key={p.slug} id={p.slug} aria-labelledby={`h-${p.slug}`} className="space-y-3">
            <h2 id={`h-${p.slug}`} className="t-display" style={{ fontSize: 24 }}><Link href={`/province/${p.slug}`}>{p.name} Province</Link></h2>
            {p.cm ? (
              <p className="text-sm">Chief Minister: <span className="font-semibold">{p.cm.name}</span> <span lang="ne" className="text-[var(--ink-500)]">{p.cm.ne}</span></p>
            ) : (
              <p className="text-sm">Chief Minister: <span className="text-[var(--ink-500)]">not named here</span></p>
            )}
            {p.reason && <p className="text-sm text-[var(--ink-700)]" role="note">{p.reason}</p>}

            {p.members.length > 0 && (
              <TableFrame label={`${p.name} Province Council of Ministers`} wide={560}>
                <thead>
                  <tr className={headRow}><th scope="col" className={th}>Name</th><th scope="col" className={th}>Ministry</th></tr>
                </thead>
                <tbody>
                  {p.members.map((m) => (
                    <tr key={m.ne} className={bodyRow}>
                      <th scope="row" className={`${td} font-normal`}>
                        <span className={m.role === 'chief-minister' ? 'font-semibold' : undefined}>{m.name}</span>
                        <span lang="ne" className="block text-xs text-[var(--ink-500)]">{m.ne}</span>
                        {m.role !== 'minister' && <span className="block text-xs text-[var(--ink-500)]">{ROLE[m.role]}</span>}
                      </th>
                      <td className={td}>
                        {m.portfolios.map((x) => (
                          <span key={x.ne} className="block">{x.en ?? <span lang="ne">{x.ne}</span>}{x.en && <span lang="ne" className="block text-xs text-[var(--ink-500)]">{x.ne}</span>}</span>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </TableFrame>
            )}
            {p.formed.length > 0 && <p className="t-meta">The office gives {p.formed.length > 1 ? 'these days for the cabinet’s forming and reshuffles' : 'this day for the cabinet’s forming'}: {p.formed.map(bs).join(', ')}.</p>}
            <p className="t-meta">
              Source: <a href={p.site} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Office of the Chief Minister and Council of Ministers, {p.name} Province</a>
              {' '}({[p.urls.cabinet && <a key="c" href={p.urls.cabinet} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">cabinet</a>, p.urls.cm && <a key="m" href={p.urls.cm} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">chief minister</a>, p.urls.former && <a key="f" href={p.urls.former} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">chief ministers since 2018</a>].filter(Boolean).flatMap((x, i) => (i ? [', ', x] : [x]))}), last changed here on {adLabel(p.read)}.
            </p>
          </section>
        ))}

        <div className="t-meta max-w-3xl"><p>{PROVINCES_NOTE}</p></div>
      </div>
    </main>
  );
}
