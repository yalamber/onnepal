import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getQuakesFresh, type QuakesSnapshot } from '@/lib/db/queries/open-data';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  title: 'Recent Earthquakes in Nepal — OnNepal Data',
  description: 'Earthquakes of magnitude 4 and above in and around Nepal over the last 90 days, from the USGS public-domain feed. Nepal open data.',
};

export const revalidate = 300;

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
        </section>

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
