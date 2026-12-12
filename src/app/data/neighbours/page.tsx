import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNeighboursForPage, type NeighboursSnapshot } from '@/lib/db/queries/open-data';
import { formatIndicator } from '@/lib/open-data-extra';
import { NEIGHBOUR_INDICATORS, NEIGHBOURS_NOTE, NEIGHBOURS_PLACE_NOTE, NEIGHBOURS_TABLE_NOTE, NEIGHBOURS_WHO, placeWords, rankOf } from '@/lib/neighbours';
import { NeighboursTable } from '@/components/data/neighbours-table';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  title: 'Nepal and Its Neighbours in Numbers: India, China and the SAARC Countries Compared',
  description: 'Nepal beside India, China and the other SAARC countries on population, GDP per person, growth, remittances, life expectancy, child deaths, electricity and internet use. World Bank figures, the latest year for each country.',
  alternates: { canonical: 'https://onnepal.com/data/neighbours' },
};

export const revalidate = 3600;

export default async function NeighboursPage() {
  const snap = await getNeighboursForPage(getDb(getD1Database())).catch((e) => {
    console.error('[data/neighbours] failed', e);
    return null as NeighboursSnapshot | null;
  });
  const rows = snap?.rows ?? [];
  const nepal = rows.find((r) => r.iso3 === 'NPL');

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Nepal and its neighbours</div>
        <h1 className="page-hero-title">Nepal, <em>beside its neighbours.</em></h1>
        <p className="page-hero-sub">
          Nepal next to the two countries it borders and the other members of the South Asian association, on eight World Bank figures.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12">
        {rows.length > 0 && nepal ? (
          <>
            <section>
              <NeighboursTable rows={rows} />
              <p className="t-meta mt-3 max-w-3xl">{NEIGHBOURS_NOTE} {NEIGHBOURS_TABLE_NOTE}</p>
              <p className="t-meta mt-2 max-w-3xl">The countries are {NEIGHBOURS_WHO} The choice is OnNepal&rsquo;s, not a World Bank grouping.</p>
              <SourceLine slug="neighbours" note={`Read from the World Bank on ${new Date(snap!.fetchedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kathmandu' })}. Names and notes are OnNepal's wording; the World Bank's code for each figure is in the list below.`} />
            </section>

            <section aria-labelledby="nepal-stands" className="max-w-3xl">
              <h2 id="nepal-stands" className="t-display mb-2" style={{ fontSize: 24 }}>Where Nepal stands</h2>
              <p className="t-meta mb-4">{NEIGHBOURS_PLACE_NOTE}</p>
              <ul className="space-y-3">
                {NEIGHBOUR_INDICATORS.map((d) => {
                  const cell = nepal.cells[d.id];
                  const rank = rankOf(rows, d.id, 'NPL');
                  if (!cell || !rank) return null;
                  return (
                    <li key={d.id} className="border-b border-[var(--ink-100)] pb-3">
                      <span className="font-medium text-[var(--ink-900)]">{d.label}:</span>{' '}
                      {formatIndicator(d.unit, cell.value)} in {cell.year}, {placeWords(rank)}.
                      <span className="block t-meta mt-1">{d.note ? `${d.note} · ` : ''}{d.id}</span>
                    </li>
                  );
                })}
              </ul>
              <p className="text-[var(--ink-700)] mt-5">
                Nepal&rsquo;s own figures year by year are on the <Link href="/data/economy" className="underline underline-offset-4">economy</Link> and{' '}
                <Link href="/data/society" className="underline underline-offset-4">health, schools, land</Link> pages.
              </p>
            </section>
          </>
        ) : (
          <section className="rounded-[var(--r-lg)] border-2 border-dashed border-[var(--ink-200)] p-8 max-w-xl">
            <h2 className="t-display" style={{ fontSize: 22 }}>The comparison is not available just now</h2>
            <p className="text-[var(--ink-500)] mt-2">
              The figures are fetched from the World Bank once an hour until they arrive. Check back later, or see them at{' '}
              <a href="https://data.worldbank.org" target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] underline underline-offset-4">data.worldbank.org</a>.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
