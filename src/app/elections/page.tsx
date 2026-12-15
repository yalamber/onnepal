import type { Metadata } from 'next';
import Link from 'next/link';
import { HOR, HOR_ELECTION, LOCAL, LOCAL_ELECTION, PA, PA_ELECTION } from '@/lib/elections';
import { fmt } from '@/components/elections/tables';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/elections' },
  title: 'Election Results in Nepal: House of Representatives 2026 and Local Elections 2022',
  description: 'Results of Nepal’s 2026 House of Representatives election in all 165 constituencies and the party vote, and of the 2022 local elections in all 753 local levels, with a page for every candidate, from the Election Commission.',
};

export default function ElectionsPage() {
  const top = HOR.parties.slice(0, 4);
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Elections</div>
        <h1 className="page-hero-title">Election results</h1>
        <p className="page-hero-sub">Results from the Election Commission of Nepal, constituency by constituency and local level by local level, with a page for every candidate.</p>
      </div>
      <div className="page-shell pb-24 grid gap-6 md:grid-cols-2 max-w-5xl">
        <Link href="/elections/house-2026" className="block rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6 hover:border-[var(--ink-900)]">
          <div className="t-meta">{HOR_ELECTION.date} · {HOR_ELECTION.dateBs}</div>
          <h2 className="t-display mt-1" style={{ fontSize: 26 }}>House of Representatives</h2>
          <p className="mt-2 text-sm text-[var(--ink-700)]">
            275 seats: 165 constituencies and 110 by party vote. {fmt(HOR.constituencies.reduce((s, c) => s + c.candidates, 0))} candidates.
          </p>
          <ul className="mt-3 text-sm space-y-1">
            {top.map((p) => <li key={p.ne}><strong>{p.prSeats + p.fptpSeats}</strong> {p.en}</li>)}
          </ul>
        </Link>
        <Link href="/elections/local-2022" className="block rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6 hover:border-[var(--ink-900)]">
          <div className="t-meta">{LOCAL_ELECTION.date} · {LOCAL_ELECTION.dateBs}</div>
          <h2 className="t-display mt-1" style={{ fontSize: 26 }}>Local elections</h2>
          <p className="mt-2 text-sm text-[var(--ink-700)]">
            Mayors and deputy mayors, chairs and vice chairs of all {LOCAL.levels.length} local levels, and the chairs of {fmt(LOCAL.levels.reduce((s, l) => s + l.wards, 0))} wards.
          </p>
        </Link>
        <Link href="/elections/provincial-2022" className="block rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6 hover:border-[var(--ink-900)] md:col-span-2">
          <div className="t-meta">{PA_ELECTION.date} · {PA_ELECTION.dateBs}</div>
          <h2 className="t-display mt-1" style={{ fontSize: 26 }}>Provincial assemblies</h2>
          <p className="mt-2 text-sm text-[var(--ink-700)]">
            The {PA.constituencies.length} members elected directly to the seven provincial assemblies, two for each House constituency. {fmt(PA.constituencies.reduce((s, c) => s + c.candidates, 0))} candidates.
          </p>
        </Link>
        <Link href="/elections/house-2026/members" className="block rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6 hover:border-[var(--ink-900)]">
          <h2 className="t-display" style={{ fontSize: 22 }}>List of members of the House</h2>
          <p className="mt-2 text-sm text-[var(--ink-700)]">All 275 elected in 2026, constituency and party-list members, to narrow by party, province or district and download.</p>
        </Link>
        <Link href="/elections/local-2022/mayors-and-chairs" className="block rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6 hover:border-[var(--ink-900)]">
          <h2 className="t-display" style={{ fontSize: 22 }}>List of mayors and chairs</h2>
          <p className="mt-2 text-sm text-[var(--ink-700)]">All {fmt(LOCAL.levels.reduce((s, l) => s + l.heads.length, 0))} mayors, deputy mayors, chairs and vice chairs elected in 2022, to narrow and download.</p>
        </Link>
        <Link href="/offices" className="block rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6 hover:border-[var(--ink-900)] md:col-span-2">
          <h2 className="t-display" style={{ fontSize: 26 }}>Who holds office</h2>
          <p className="mt-2 text-sm text-[var(--ink-700)]">A page for every elected office, from the House to the ward, with the person elected to it.</p>
        </Link>
      </div>
    </main>
  );
}
