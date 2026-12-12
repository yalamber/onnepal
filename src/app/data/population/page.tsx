import type { Metadata } from 'next';
import Link from 'next/link';
import {
  DENSITY_CLASSES, POPULATION, POPULATION_NOTE, POPULATION_YEAR, density, formatDensity, nationalTotals, provinceTotals, roundPeople, share,
  sortDistricts, womenPer100Men,
} from '@/lib/population';
import { DistrictTable } from '@/components/data/district-table';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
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
          About {roundPeople(nepal.total)} people in 77 districts in {POPULATION_YEAR}: from {roundPeople(most.total)} in {most.name} to {roundPeople(fewest.total)} in {fewest.name}.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12">
        <p className="max-w-3xl rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper-2)] px-4 py-3 text-sm text-[var(--ink-700)]">
          {POPULATION_NOTE} The counts themselves are in the National Population and Housing Census 2021, from the{' '}
          <a href="https://nsonepal.gov.np" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">National Statistics Office</a>.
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
                <span className="flex items-center gap-2">
                  <span aria-hidden="true" className="block h-2.5 rounded-r-[4px] bg-[var(--accent)]" style={{ width: `${Math.max(2, (p.total / largest) * 100) * 0.72}%` }} />
                  <span className="text-[var(--ink-900)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{roundPeople(p.total)}</span>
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
          <DistrictTable rows={rows} />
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
            note={`Reference year ${POPULATION_YEAR}; projections prepared by the US Census Bureau from Nepal's censuses and published by UNFPA. Shown here to three figures; the JSON has them in full. Areas are worked out from the map's district shapes (Open Knowledge Nepal, MIT), so densities are approximate.`}
          />
        </section>
      </div>
    </main>
  );
}
