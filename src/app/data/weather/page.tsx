import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNepalWeatherFresh, type NepalWeatherSnapshot } from '@/lib/db/queries/open-data';
import { weatherLabel } from '@/lib/open-data';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/data/weather' },
  title: 'Nepal Weather Forecast: 7 Days, 17 Cities (आजको मौसम)',
  description: 'Current conditions and the 7-day forecast for 17 Nepal cities, from the Terai to Namche Bazaar. Nepal open data via Open-Meteo (CC BY 4.0).',
};

export const revalidate = 600;

function weekday(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
}

export default async function WeatherPage() {
  const now = new Date();
  const db = getDb(getD1Database());
  const snap = await getNepalWeatherFresh(db, now).catch((e) => {
    console.error('[data/weather] failed', e);
    return null as NepalWeatherSnapshot | null;
  });
  const places = snap?.places ?? [];

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Weather</div>
        <h1 className="page-hero-title">Seven days, <em>seventeen places.</em></h1>
        <p className="page-hero-sub">
          From the Terai plains to the Khumbu: what it&rsquo;s like now and the week ahead,
          in Nepal time.
        </p>
        <p className="mt-4">
          <Link href="/map#o=provinces,weather" className="t-meta underline underline-offset-4 text-[var(--accent)]">View on the map →</Link>
        </p>
      </div>

      <div className="page-shell pb-24 space-y-10">
        {places.length === 0 ? (
          <p className="text-[var(--ink-500)]">The forecast couldn&rsquo;t be loaded right now. Try again in a few minutes.</p>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {places.map((p) => (
              <article key={p.slug} className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="t-display" style={{ fontSize: 20 }}>
                    <Link href={`/city/${p.slug}`} className="hover:text-[var(--accent)]">{p.name}</Link>
                  </h2>
                  <div className="text-right">
                    <span className="t-display" style={{ fontSize: 24 }}>{p.tempC != null ? `${Math.round(p.tempC)}°` : '—'}</span>
                    <span className="t-meta ml-2">{p.weatherCode != null ? weatherLabel(p.weatherCode) : ''}</span>
                  </div>
                </div>
                <ol className="grid grid-cols-7 gap-1 mt-4 text-center">
                  {p.forecast.map((d) => (
                    <li key={d.day} title={`${weatherLabel(d.code)}${d.rainPct != null ? `, ${d.rainPct}% chance of rain` : ''}`}>
                      <div className="t-meta">{weekday(d.day)}</div>
                      <div className="text-sm text-[var(--ink-900)] mt-1" style={{ fontVariantNumeric: 'tabular-nums' }}>{d.maxC}°</div>
                      <div className="text-sm text-[var(--ink-500)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{d.minC}°</div>
                      <div className="t-meta mt-1" style={{ minHeight: '1.2em' }}>
                        {d.rainPct != null && d.rainPct >= 30 ? `${d.rainPct}%` : ''}
                      </div>
                    </li>
                  ))}
                </ol>
              </article>
            ))}
          </section>
        )}

        <section>
          <SourceLine
            slug="weather"
            note="Model forecast for each city's coordinates; percentages are the day's highest chance of rain, shown from 30%. Mountain weather changes fast — check local forecasts before treks."
          />
        </section>
      </div>
    </main>
  );
}
