import type { Metadata } from 'next';
import Link from 'next/link';
import { DISTRICTS, canonicalDistrictSlug, districtBySlug, districtTowns, districtTreks, districtsByProvince } from '@/lib/districts';
import { districtPopulation } from '@/lib/population';
import { hospitalsIn } from '@/lib/hospitals';
import { firstParam } from '@/lib/calendar/bs';
import { COMPARE_NOTE, comparePair, compareRows, type CompareSide } from '@/lib/districts/compare';
import '@/components/calendar/calendar.css';

export const metadata: Metadata = {
  title: 'Compare Two Districts of Nepal: People, Area and What Is Mapped',
  description: 'Any two of Nepal’s 77 districts side by side: province, local levels, people and density (UNFPA projection), age, and the health facilities, banks and petrol pumps mapped in OpenStreetMap.',
  // One address for search engines, whatever pair is chosen.
  alternates: { canonical: 'https://onnepal.com/districts/compare' },
};

export const dynamic = 'force-dynamic';

const SLUGS = DISTRICTS.map((d) => d.slug);

function side(slug: string): CompareSide {
  const facts = districtBySlug(slug)!;
  return {
    facts,
    people: districtPopulation(facts.name),
    hospitals: hospitalsIn(facts.name).length,
    treks: districtTreks(facts.name).length,
    towns: districtTowns(facts.name).length,
  };
}

function Picker({ name, value, label }: { name: string; value: string; label: string }) {
  return (
    <label className="cal-field">
      {label}
      <select name={name} defaultValue={value}>
        {districtsByProvince().map((p) => (
          <optgroup key={p.province} label={`${p.province} Province`}>
            {p.districts.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

export default async function CompareDistrictsPage({ searchParams }: { searchParams: Promise<{ a?: string | string[]; b?: string | string[] }> }) {
  const raw = await searchParams;
  const pair = comparePair(firstParam(raw.a), firstParam(raw.b), (s) => canonicalDistrictSlug(s, SLUGS));
  const [A, B] = [side(pair.a), side(pair.b)];
  const rows = compareRows(A, B);
  const groups = [...new Set(rows.map((r) => r.group))];

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Districts · Compare</div>
        <h1 className="page-hero-title">{A.facts.name} <em>and</em> {B.facts.name}.</h1>
        <p className="page-hero-sub">Any two of Nepal&rsquo;s 77 districts side by side, from the figures their own pages show.</p>
      </div>

      <div className="page-shell pb-24 space-y-10 max-w-4xl">
        <form className="cal-form" method="get" action="/districts/compare">
          <Picker name="a" value={pair.a} label="District" />
          <Picker name="b" value={pair.b} label="Compare with" />
          <button type="submit" className="btn btn-primary">Compare</button>
        </form>

        <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]" role="region" aria-label={`${A.facts.name} and ${B.facts.name} compared`} tabIndex={0}>
          <table className="w-full text-sm" style={{ minWidth: 520 }}>
            <caption className="sr-only">{A.facts.name} and {B.facts.name}, side by side</caption>
            <thead>
              <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)]">
                <td className="px-4 py-3" />
                {[A, B].map((s) => (
                  <th key={s.facts.slug} scope="col" className="px-4 py-3 font-medium text-[var(--ink-900)]" style={{ width: '36%' }}>
                    <Link href={`/district/${s.facts.slug}`} className="underline underline-offset-4 decoration-[var(--ink-300)] hover:decoration-[var(--ink-900)]">{s.facts.name}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            {groups.map((g) => (
              <tbody key={g} style={{ fontVariantNumeric: 'tabular-nums' }}>
                <tr className="border-b border-[var(--ink-100)]">
                  <th scope="rowgroup" colSpan={3} className="t-meta font-normal text-left px-4 pt-4 pb-2">{g}</th>
                </tr>
                {rows.filter((r) => r.group === g).map((r) => (
                  <tr key={r.label} className="border-b border-[var(--ink-100)] align-top">
                    <th scope="row" className="px-4 py-2.5 text-left font-normal text-[var(--ink-700)]">{r.label}</th>
                    <td className="px-4 py-2.5 text-[var(--ink-900)]">{r.a}</td>
                    <td className="px-4 py-2.5 text-[var(--ink-900)]">{r.b}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>

        <p className="t-meta max-w-3xl">
          {COMPARE_NOTE} The sources and their licences are on each district&rsquo;s page, the{' '}
          <Link href="/data/population" className="underline underline-offset-4">population</Link> and{' '}
          <Link href="/data/hospitals" className="underline underline-offset-4">hospitals</Link> pages.
        </p>
        <p className="t-meta">
          <Link href="/districts" className="underline underline-offset-4">All 77 districts</Link>
        </p>
      </div>
    </main>
  );
}
