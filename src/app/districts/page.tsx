import type { Metadata } from 'next';
import Link from 'next/link';
import { ALSO_WRITTEN, districtsByProvince } from '@/lib/districts';
import { POPULATION_NOTE, POPULATION_YEAR, density, districtPopulation, formatDensity, roundPeople } from '@/lib/population';

export const metadata: Metadata = {
  title: 'The 77 Districts of Nepal, by Province',
  description: 'Every district of Nepal by province, each with its own page: a map, its local levels, people and density, hospitals and other places mapped in it, and its treks.',
  alternates: { canonical: 'https://onnepal.com/districts' },
};

export default function DistrictsPage() {
  const groups = districtsByProvince();
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Districts · जिल्ला</div>
        <h1 className="page-hero-title">Seventy-seven <em>districts.</em></h1>
        <p className="page-hero-sub">
          Seven provinces, 77 districts, 753 local levels. Each district has a page with its map, its local levels and its numbers.
        </p>
        <p className="mt-4">
          <Link href="/map#o=provinces,districts" className="t-meta underline underline-offset-4 text-[var(--accent)]">See them on the map →</Link>
          <Link href="/data/population" className="t-meta underline underline-offset-4 text-[var(--accent)] ml-5">Compare their numbers →</Link>
          <Link href="/districts/compare" className="t-meta underline underline-offset-4 text-[var(--accent)] ml-5">Compare any two →</Link>
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12">
        {groups.map(({ province, districts }) => (
          <section key={province} aria-labelledby={`province-${province.toLowerCase()}`}>
            <h2 id={`province-${province.toLowerCase()}`} className="t-display mb-4" style={{ fontSize: 24 }}>
              <Link href={`/province/${province.toLowerCase()}`} className="hover:underline underline-offset-4">{province}</Link> <span className="t-meta ml-2" style={{ fontSize: 12 }}>{districts.length} districts</span>
            </h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {districts.map((d) => {
                const p = districtPopulation(d.name);
                return (
                  <li key={d.slug}>
                    <Link href={`/district/${d.slug}`} className="flex items-baseline justify-between gap-4 h-full px-4 py-3 rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper)] hover:border-[var(--ink-900)] transition-colors">
                      <span>
                        <span className="block font-medium text-[var(--ink-900)]">{d.name}{ALSO_WRITTEN[d.slug] ? <span className="font-normal text-[var(--ink-500)]"> ({ALSO_WRITTEN[d.slug][0]})</span> : null}</span>
                        <span className="block text-sm text-[var(--ink-500)]">{d.localLevels.length} local levels</span>
                      </span>
                      {p && (
                        <span className="text-right text-sm text-[var(--ink-700)] shrink-0" style={{ fontVariantNumeric: 'tabular-nums' }}>
                          <span className="block">{roundPeople(p.total)} people</span>
                          <span className="block text-[var(--ink-500)]">{formatDensity(density(p))} per km²</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <p className="t-meta max-w-3xl">
          People are the United Nations&rsquo; projection for {POPULATION_YEAR}. {POPULATION_NOTE} Boundaries and local levels from Open Knowledge Nepal (MIT).
        </p>
      </div>
    </main>
  );
}
