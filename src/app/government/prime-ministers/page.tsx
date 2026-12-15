import type { Metadata } from 'next';
import Link from 'next/link';
import { PM_NOTE, PRIME_MINISTERS, cabinetDates, ministerRows, primeMinisterRows } from '@/lib/government';
import { termLabel } from '@/lib/government/rules';
import { adLabel } from '@/lib/calendar/bs';
import { TableFrame, bodyRow, headRow, td, th, thR, tdR } from '@/components/elections/tables';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/government/prime-ministers' },
  title: 'Prime Ministers of Nepal: Full List Since 1806',
  description: 'Every prime minister of Nepal from Bhimsen Thapa to today, with their terms in Bikram Sambat and the common calendar, as the Office of the Prime Minister and Council of Ministers lists them.',
};

export default function PrimeMinistersPage() {
  const list = primeMinisterRows();
  const pm = ministerRows().find((r) => r.role === 'prime-minister');
  const since = cabinetDates().formed;

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/offices">Who holds office</Link> · <Link href="/government">Council of Ministers</Link></div>
        <h1 className="page-hero-title">Prime ministers of Nepal</h1>
        <p className="page-hero-sub">
          {list.length} people have led Nepal&rsquo;s government before the present Prime Minister, as the Office of the Prime Minister and Council of Ministers lists them, from Bhimsen Thapa in 1806.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-6">
        {pm && (
          <p className="text-sm">
            Now: <Link href="/government" className="font-semibold underline underline-offset-4">{pm.name}</Link>
            {since && <>, at the head of the cabinet the office lists as formed on {since.bs} BS ({since.ad})</>}.
          </p>
        )}

        <TableFrame label="Prime ministers of Nepal" wide={640}>
          <thead>
            <tr className={headRow}>
              <th scope="col" className={thR}>No.</th>
              <th scope="col" className={th}>Name</th>
              <th scope="col" className={th}>Terms</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.n} className={bodyRow}>
                <td className={`${tdR} align-top`}>{r.n}</td>
                <th scope="row" className={`${td} font-normal align-top`}>
                  {r.name}
                  <span lang="ne" className="block text-xs text-[var(--ink-500)]">{r.ne}</span>
                  {r.title !== 'Prime Minister' && <span className="block text-xs text-[var(--ink-500)]">{r.title}</span>}
                </th>
                <td className={`${td} align-top`}>
                  {r.terms.map((t) => {
                    const l = termLabel(t);
                    return (
                      <span key={t.printed} className="block">
                        {l.bs}{l.ad && <span className="text-[var(--ink-500)]"> ({l.ad})</span>}
                        {t.title && t.title !== r.title && <span className="text-[var(--ink-500)]"> as {t.title}</span>}
                      </span>
                    );
                  })}
                  {r.unread.map((u) => <span key={u} lang="ne" className="block text-[var(--ink-500)]">{u} (as printed)</span>)}
                </td>
              </tr>
            ))}
          </tbody>
        </TableFrame>

        <div className="t-meta max-w-3xl space-y-2">
          <p>{PM_NOTE}</p>
          <p>Source: <a href={PRIME_MINISTERS.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Office of the Prime Minister and Council of Ministers, &ldquo;नेपालका पुर्व प्रधानमन्त्रीहरु&rdquo;</a>, last changed here on {adLabel(PRIME_MINISTERS.asOf)}.</p>
        </div>
      </div>
    </main>
  );
}
