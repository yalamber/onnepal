import type { Metadata } from 'next';
import Link from 'next/link';
import { CABINET, GOVERNMENT_NOTE, ROLE_LABEL, cabinetDates, ministerRows } from '@/lib/government';
import { adLabel } from '@/lib/calendar/bs';
import { NameLink, TableFrame, bodyRow, headRow, td, th } from '@/components/elections/tables';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/government' },
  title: 'Council of Ministers of Nepal: Prime Minister and Ministers',
  description: 'Nepal’s Prime Minister and ministers with their ministries, as the Office of the Prime Minister and Council of Ministers lists them, with each minister’s party and House seat.',
};

export default function GovernmentPage() {
  const rows = ministerRows();
  const pm = rows.find((r) => r.role === 'prime-minister');
  const dates = cabinetDates();
  const ministers = rows.filter((r) => r.role !== 'prime-minister');
  const ofState = ministers.some((r) => r.role === 'minister-of-state');

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/offices">Who holds office</Link></div>
        <h1 className="page-hero-title">Council of Ministers</h1>
        <p className="page-hero-sub">
          {pm ? <>The Prime Minister, {pm.name}, and {ministers.length} {ofState ? 'ministers and ministers of state' : 'ministers'}</> : <>The ministers</>}, as the Office of the Prime Minister and Council of Ministers lists them.
          {dates.formed && <> The cabinet was formed on {dates.formed.bs} BS ({dates.formed.ad}){dates.latest && <> and last changed on {dates.latest.bs} BS ({dates.latest.ad})</>}.</>}
        </p>
      </div>

      <div className="page-shell pb-24 space-y-8">
        <TableFrame label="Council of Ministers" wide={680}>
          <thead>
            <tr className={headRow}>
              <th scope="col" className={th}>Name</th>
              <th scope="col" className={th}>Ministry</th>
              <th scope="col" className={th}>Party</th>
              <th scope="col" className={th}>In the House</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.ne} className={bodyRow}>
                <th scope="row" className={`${td} font-normal`}>
                  <span className={r.role === 'prime-minister' ? 'font-semibold' : undefined}>{r.name}</span>
                  {r.spelled === 'onnepal' && <span className="text-xs text-[var(--ink-500)]"> (OnNepal&rsquo;s spelling)</span>}
                  <span lang="ne" className="block text-xs text-[var(--ink-500)]">{r.ne}</span>
                  {r.role !== 'minister' && <span className="block text-xs text-[var(--ink-500)]">{ROLE_LABEL[r.role]}</span>}
                </th>
                <td className={td}>
                  {r.portfolios.map((p) => (
                    <span key={p.ne} className="block">
                      {r.site ? <a href={r.site} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{p.en}</a> : p.en}
                      <span lang="ne" className="block text-xs text-[var(--ink-500)]">{p.ne}</span>
                    </span>
                  ))}
                </td>
                <td className={td}>{r.house?.party ?? <span className="text-[var(--ink-500)]">–</span>}</td>
                <td className={`${td} whitespace-nowrap`}>
                  {r.house
                    ? r.house.seat
                      ? <><NameLink href={r.house.seat.href}>{r.house.seat.name}</NameLink>{r.house.office && <Link href={r.house.office} className="block text-xs text-[var(--ink-500)] underline underline-offset-2">the seat now</Link>}</>
                      : <span>Party list</span>
                    : <span className="text-[var(--ink-500)] whitespace-normal">{r.ambiguous ? 'Two members of the House have this name' : 'Not matched to a member'}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </TableFrame>
        {pm && <p className="text-sm">A prime minister keeps the ministries not given to a minister; the office lists {pm.portfolios.map((p) => p.en).join(' and ')} with the Prime Minister.</p>}

        {dates.all.length > 1 && (
          <section>
            <h2 className="t-display" style={{ fontSize: 22 }}>Formed and reshuffled</h2>
            <p className="text-sm mt-2">The days the office lists for this cabinet&rsquo;s forming, enlarging and reshuffling:</p>
            <ul className="text-sm mt-2 space-y-1">
              {dates.all.map((d) => <li key={d.bs}>{d.bs} BS{d.ad && <span className="text-[var(--ink-500)]"> ({d.ad})</span>}</li>)}
            </ul>
          </section>
        )}

        <p className="text-sm"><Link href="/government/prime-ministers" className="underline underline-offset-4">Nepal&rsquo;s prime ministers since 1806</Link>, as the same office lists them. The seven <Link href="/government/provinces" className="underline underline-offset-4">provincial governments</Link>, as their own offices list them.</p>

        <div className="t-meta max-w-3xl space-y-2">
          <p>{GOVERNMENT_NOTE} The party and seat are from the 2026 results and Parliament&rsquo;s list of members.</p>
          <p>Source: <a href={CABINET.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Office of the Prime Minister and Council of Ministers, &ldquo;मन्त्रिपरिषद्&rdquo;</a>, last changed here on {adLabel(CABINET.asOf)}.</p>
        </div>
      </div>
    </main>
  );
}
