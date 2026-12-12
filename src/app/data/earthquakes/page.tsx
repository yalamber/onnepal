import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getBigQuakesForPage, getQuakesFresh, type QuakesSnapshot } from '@/lib/db/queries/open-data';
import { BIG_QUAKES_CHANGES, BIG_QUAKES_NOTE, ISC_GEM, quakeDate, quakeTitle } from '@/lib/big-quakes';
import { SourceLine } from '@/components/data/source-line';
import { QUAKE_FEED_PATH } from '@/lib/quake-feed';

export const metadata: Metadata = {
  title: 'Earthquakes in Nepal: Recent, and the Large Ones Since 1900 (भूकम्प)',
  description: 'Earthquakes of magnitude 4 and above in and around Nepal over the last 90 days, and the catalogued ones of magnitude 6 or more since 1900, from 1934 to 2015 and after. USGS and ISC-GEM catalogues. Nepal open data.',
  // The feed, so a feed reader finds it from the page's address.
  // A plain address: vinext does not render the form with a title.
  alternates: { canonical: 'https://onnepal.com/data/earthquakes', types: { 'application/atom+xml': QUAKE_FEED_PATH } },
};

export const revalidate = 300;

/** The data as JSON: a file, not a page, so a plain link. */
const JSON_ADDRESS = '/api/data/earthquakes';

function relativeDays(timeMs: number, now: number): string {
  const days = Math.floor((now - timeMs) / 86_400_000);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}

function magTone(mag: number): string {
  if (mag >= 6) return 'var(--crimson-600)';
  if (mag >= 5) return 'var(--saffron-100)';
  return 'var(--ink-100)';
}

function magInk(mag: number): string {
  return mag >= 6 ? '#ffffff' : 'var(--ink-900)';
}

export default async function EarthquakesPage() {
  const now = new Date();
  const db = getDb(getD1Database());
  const snap = await getQuakesFresh(db, now).catch((e) => {
    console.error('[data/earthquakes] failed', e);
    return null as QuakesSnapshot | null;
  });
  const quakes = snap?.quakes ?? [];
  const big = (await getBigQuakesForPage(db, now).catch(() => null))?.quakes ?? [];
  // Newest first for reading down the century; the list arrives largest first.
  const byDate = [...big].sort((a, b) => b.timeMs - a.timeMs);
  const largest = quakes.reduce<(typeof quakes)[number] | null>((m, q) => (!m || q.mag > m.mag ? q : m), null);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Earthquakes</div>
        <h1 className="page-hero-title">The ground, <em>monitored.</em></h1>
        <p className="page-hero-sub">
          Magnitude 4+ events in and around Nepal over the last 90 days, from the US
          Geological Survey&rsquo;s public-domain feed. For preparedness, not panic.
        </p>
        <p className="mt-4">
          <Link href="/map#o=provinces,quakes" className="t-meta underline underline-offset-4 text-[var(--accent)]">View on the map →</Link>
          {big.length > 0 && (
            <a href="#big-quakes" className="t-meta underline underline-offset-4 text-[var(--accent)] ml-5">The large ones since 1900 ↓</a>
          )}
        </p>
      </div>

      <div className="page-shell pb-24 space-y-10">
        <section>
          {!snap ? (
            <p className="text-[var(--ink-500)]">The USGS feed couldn&rsquo;t be loaded right now. Try again in a few minutes.</p>
          ) : quakes.length === 0 ? (
            <p className="text-[var(--ink-500)]">No magnitude-4+ events recorded in the window — a quiet stretch.</p>
          ) : (
            <>
            {largest && (
              <p className="text-[var(--ink-700)] mb-6 max-w-2xl">
                <strong>{quakes.length}</strong> event{quakes.length === 1 ? '' : 's'} in 90 days.
                {' '}Largest: <strong>M{largest.mag.toFixed(1)}</strong>, {largest.place},
                {' '}{relativeDays(largest.timeMs, now.getTime())}.
              </p>
            )}
            <ul className="space-y-3 max-w-2xl">
              {quakes.map((q) => (
                <li key={q.id}>
                  <a
                    href={q.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-4 p-4 rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper)] hover:border-[var(--ink-900)] transition-colors"
                  >
                    <span
                      className="shrink-0 rounded-full flex items-center justify-center font-semibold"
                      style={{ width: 52, height: 52, background: magTone(q.mag), color: magInk(q.mag), fontVariantNumeric: 'tabular-nums' }}
                    >
                      {q.mag.toFixed(1)}
                    </span>
                    <span>
                      <span className="block text-[var(--ink-900)]">{q.place}</span>
                      <span className="t-meta">
                        {new Date(q.timeMs).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kathmandu' })} NPT
                        {' '}· {relativeDays(q.timeMs, now.getTime())} · depth {Math.round(q.depthKm)} km
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            </>
          )}
          <SourceLine slug="earthquakes" note="Magnitudes are revised as USGS reviews events — each entry links to its event page." />
          <p className="t-meta mt-2">
            Follow new ones in a feed reader: <a href={QUAKE_FEED_PATH} className="underline underline-offset-4">{QUAKE_FEED_PATH}</a> (Atom).
          </p>
        </section>

        {big.length > 0 && (
          <section aria-labelledby="big-quakes" className="max-w-3xl">
            <h2 id="big-quakes" className="t-display" style={{ fontSize: 26 }}>The large ones since 1900</h2>
            <p className="text-[var(--ink-700)] mt-2">
              The {big.length} catalogued earthquakes of magnitude 6 or more in and around Nepal. The largest: <strong>M{big[0].mag.toFixed(1)}</strong>, the {quakeTitle(big[0])} of {quakeDate(big[0].timeMs)}.
              {' '}<Link href="/map#o=provinces,bigquakes" className="text-[var(--accent)] underline underline-offset-4">See them on the map</Link>.
            </p>
            <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)] mt-5" role="region" aria-label="Large earthquakes since 1900" tabIndex={0}>
              <table className="w-full text-sm" style={{ minWidth: 520 }}>
                <thead>
                  <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)]">
                    <th scope="col" className="t-meta font-normal px-3 py-2.5">Date</th>
                    <th scope="col" className="t-meta font-normal px-3 py-2.5 text-right">Magnitude</th>
                    <th scope="col" className="t-meta font-normal px-3 py-2.5">Earthquake</th>
                    <th scope="col" className="t-meta font-normal px-3 py-2.5 text-right">Depth</th>
                  </tr>
                </thead>
                <tbody>
                  {byDate.map((q) => (
                    <tr key={q.id} className="border-b border-[var(--ink-200)] last:border-0 align-top">
                      <td className="px-3 py-2.5 whitespace-nowrap text-[var(--ink-700)]">{quakeDate(q.timeMs)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-[var(--ink-900)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{q.mag.toFixed(1)}</td>
                      <th scope="row" className="px-3 py-2.5 text-left font-normal">
                        <a href={q.url} target="_blank" rel="noopener noreferrer" className="text-[var(--ink-900)] underline underline-offset-4 decoration-[var(--ink-300)] hover:decoration-[var(--ink-900)]">{quakeTitle(q)}</a>
                        {q.name && q.place && <span className="block text-xs text-[var(--ink-500)]">{q.place}</span>}
                        {q.source === 'isc-gem' && <span className="block text-xs text-[var(--ink-500)]">ISC-GEM catalogue</span>}
                      </th>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-[var(--ink-700)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{q.depthKm == null || q.source === 'isc-gem' ? '' : `${Math.round(q.depthKm)} km`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="t-meta mt-3">
              {BIG_QUAKES_NOTE} Source:{' '}
              <a href="https://earthquake.usgs.gov/earthquakes/search/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">USGS earthquake catalogue</a> (public domain); events before 1973 are from the{' '}
              <a href="https://doi.org/10.31905/d808b825" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">ISC-GEM Earthquake Catalogue</a> of the {ISC_GEM.by},{' '}
              <a href={ISC_GEM.licenseUrl} target="_blank" rel="license noopener noreferrer" className="underline underline-offset-4">{ISC_GEM.license}</a>, and this list is offered on the same terms.
              {' '}<Link href="/data/earthquakes/2015" className="underline underline-offset-4">The 2015 Gorkha earthquake and the year after</Link>.{' '}{BIG_QUAKES_CHANGES} JSON: <a href={JSON_ADDRESS} className="underline underline-offset-4">{JSON_ADDRESS}</a> (<code>largest</code>).
            </p>
          </section>
        )}

        <section className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-8 max-w-2xl">
          <h2 className="t-display" style={{ fontSize: 20 }}>Felt one?</h2>
          <p className="text-[var(--ink-700)] mt-2">
            Nepal&rsquo;s own seismology network publishes local readings at{' '}
            <a href="https://seismonepal.gov.np" target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] underline underline-offset-4">seismonepal.gov.np</a>
            {' '}— and &ldquo;drop, cover, hold on&rdquo; still beats doorframes.
          </p>
        </section>
      </div>
    </main>
  );
}
