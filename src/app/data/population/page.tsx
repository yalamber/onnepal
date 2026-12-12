import type { Metadata } from 'next';
import Link from 'next/link';
import {
  AREA_NOTE, DENSITY_CLASSES, POPULATION, POPULATION_CHANGES, POPULATION_NOTE, POPULATION_YEAR, density, formatDensity, nationalTotals, provinceTotals, roundPeople, share,
  sortDistricts, womenPer100Men,
} from '@/lib/population';
import { DistrictTable } from '@/components/data/district-table';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/data/population' },
  title: `Nepal Population by District (${POPULATION_YEAR} projection)`,
  description: `People, density, age and the balance of women and men in each of Nepal's 77 districts and 7 provinces: UNFPA's ${POPULATION_YEAR} projection (CC BY 3.0 IGO), as a sortable table, a map layer and JSON.`,
};

export default function PopulationPage() {
  const rows = POPULATION.districts;
  const nepal = nationalTotals(rows);
  const provinces = provinceTotals(rows);
  const most = sortDistricts(rows, 'total', true)[0];
  const fewest = sortDistricts(rows, 'total', false)[0];
  const largest = Math.max(...provinces.map((p) => p.total));

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Population</div>
        <h1 className="page-hero-title">Who lives where, <em>district by district.</em></h1>
        <p className="page-hero-sub">
          UNFPA&rsquo;s projection for {POPULATION_YEAR} puts about {roundPeople(nepal.total)} people in 77 districts: from {roundPeople(most.total)} in {most.name} to {roundPeople(fewest.total)} in {fewest.name}.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12">
        <p className="max-w-3xl rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper-2)] px-4 py-3 text-sm text-[var(--ink-700)]">
          {POPULATION_NOTE} The counts themselves are in the National Population and Housing Census 2021, from the{' '}
          <a href="https://nsonepal.gov.np" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">National Statistics Office</a>;
          for the country&rsquo;s total year by year, see <Link href="/data/economy" className="underline underline-offset-4">the World Bank&rsquo;s series</Link>, which is lower.
        </p>

        <section>
          <dl className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-6">
            {([
              ['People', roundPeople(nepal.total)],
              ['Per km²', formatDensity(density(nepal))],
              ['Under 15', share(nepal.under15, nepal.total)],
              ['Women per 100 men', String(womenPer100Men(nepal))],
            ] as const).map(([label, value]) => (
              <div key={label} className="border-t border-[var(--ink-900)] pt-3">
                <dt className="t-meta">{label}</dt>
                <dd className="t-display mt-1" style={{ fontSize: 30 }}>{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <h2 className="t-display mb-4" style={{ fontSize: 24 }}>By province</h2>
          <ul className="space-y-2.5 max-w-3xl">
            {provinces.map((p) => (
              <li key={p.name} className="grid grid-cols-[7.5rem_1fr] sm:grid-cols-[9rem_1fr_13rem] items-center gap-x-3 gap-y-0.5 text-sm">
                <span className="font-medium text-[var(--ink-900)]">{p.name}</span>
                <span className="flex items-center gap-2 min-w-0">
                  {/* The track takes what room there is; each bar is its share of the longest, so they stay in proportion at any width. */}
                  <span aria-hidden="true" className="block flex-1 min-w-0">
                    <span className="block h-2.5 rounded-r-[4px] bg-[var(--accent)]" style={{ width: `${(p.total / largest) * 100}%` }} />
                  </span>
                  <span className="shrink-0 w-[5.75rem] text-[var(--ink-900)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{roundPeople(p.total)}</span>
                </span>
                <span className="col-span-2 sm:col-span-1 text-xs sm:text-sm text-[var(--ink-500)] sm:text-right">
                  {share(p.total, nepal.total)} of Nepal · {formatDensity(density(p))} per km²
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 mb-4">
            <h2 className="t-display" style={{ fontSize: 24 }}>By district</h2>
            <Link href="/map#o=density" className="text-sm text-[var(--accent)] underline underline-offset-4">See people per km² on the map</Link>
          </div>
          <DistrictTable />
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-500)]" aria-label="People per km², the colours used here and on the map">
            {DENSITY_CLASSES.map((c) => (
              <li key={c.label} className="inline-flex items-center gap-1.5">
                <i aria-hidden="true" className="inline-block h-3 w-3 rounded-[3px] border border-[var(--ink-200)]" style={{ background: c.color }} />
                {c.label}
              </li>
            ))}
            <li>people per km²</li>
          </ul>
        </section>

        <section>
          <SourceLine
            slug="population"
            note={`Reference year ${POPULATION_YEAR}; modelled by the US Census Bureau from the 2001 and 2011 censuses and published by UNFPA. ${POPULATION_CHANGES} Shown here to two figures; the JSON has the source's numbers in full. ${AREA_NOTE}`}
          />
        </section>
      </div>
    </main>
  );
}
