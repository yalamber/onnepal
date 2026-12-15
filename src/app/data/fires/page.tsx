import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getFiresForPage, getHistory, type FiresSnapshot } from '@/lib/db/queries/open-data';
import { nepalMap } from '@/lib/open-data-extra';
import { kathmanduDayIso } from '@/lib/festivals';
import { TrendBlock, dayLabel } from '@/components/data/trend-svg';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/data/fires' },
  title: 'Forest Fire Hotspots in Nepal, Last 7 Days',
  description: 'Satellite-detected fire hotspots inside Nepal over the last 7 days, mapped and grouped by nearest town, from NASA FIRMS (NOAA-20 VIIRS). Nepal open data.',
};

export const revalidate = 900;

const MAP_W = 640;

export default async function FiresPage() {
  const now = new Date();
  const db = getDb(getD1Database());
  const [snap, history] = await Promise.all([
    getFiresForPage(db, now).catch((e) => { console.error('[data/fires] failed', e); return null as FiresSnapshot | null; }),
    getHistory(db, 'fires', 365).catch(() => []),
  ]);
  const hotspots = snap?.hotspots ?? [];
  const last24h = hotspots.filter((h) => now.getTime() - h.timeMs < 86_400_000);

  // Per-day counts for the snapshot's 7 days (Nepal days, oldest first).
  const perDay = new Map<string, number>();
  for (const h of hotspots) {
    const d = kathmanduDayIso(new Date(h.timeMs));
    perDay.set(d, (perDay.get(d) ?? 0) + 1);
  }
  const days = [...perDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  const maxDay = Math.max(1, ...days.map(([, n]) => n));

  const byPlace = new Map<string, number>();
  for (const h of hotspots) {
    if (!h.near) continue;
    byPlace.set(h.near.name, (byPlace.get(h.near.name) ?? 0) + 1);
  }
  const topPlaces = [...byPlace.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);

  const historyPoints = history
    .filter((h) => typeof h.payload.count === 'number')
    .map((h) => ({ label: dayLabel(h.day), value: h.payload.count as number }));

  const map = nepalMap(MAP_W);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Fire hotspots</div>
        <h1 className="page-hero-title">Fire hotspots seen from satellites</h1>
        <p className="page-hero-sub">
          Heat anomalies detected inside Nepal by the NOAA-20 satellite over the last seven days.
          Fire season peaks March–May, when it also drives the valley&rsquo;s worst air.
        </p>
        <p className="mt-4">
          <Link href="/map#o=provinces,fires" className="t-meta underline underline-offset-4 text-[var(--accent)]">View on the map →</Link>
        </p>
      </div>

      <div className="page-shell pb-24 space-y-14">
        {!snap ? (
          <p className="text-[var(--ink-500)]">The NASA FIRMS feed couldn&rsquo;t be loaded right now. Try again in a little while.</p>
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 max-w-md">
              <div className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-5">
                <div className="t-meta">Last 24 hours</div>
                <div className="t-display mt-1" style={{ fontSize: 36 }}>{last24h.length}</div>
                <div className="t-meta mt-1">hotspots</div>
              </div>
              <div className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-5">
                <div className="t-meta">Last 7 days</div>
                <div className="t-display mt-1" style={{ fontSize: 36 }}>{hotspots.length}</div>
                <div className="t-meta mt-1">hotspots</div>
              </div>
            </section>

            <section>
              <h2 className="t-eyebrow mb-4">Where · last 7 days</h2>
              <svg
                viewBox={`0 0 ${MAP_W} ${map.height}`}
                className="w-full max-w-3xl"
                role="img"
                aria-label={`Map of Nepal with ${hotspots.length} fire hotspots from the last 7 days; ${last24h.length} in the last 24 hours shown darker.`}
              >
                <path d={map.outline} fill="var(--ink-100)" stroke="var(--ink-300)" strokeWidth="1" />
                {hotspots.map((h, i) => {
                  const [x, y] = map.project(h.lon, h.lat);
                  const recent = now.getTime() - h.timeMs < 86_400_000;
                  return (
                    <circle
                      key={i}
                      cx={x.toFixed(1)}
                      cy={y.toFixed(1)}
                      r={recent ? 3.5 : 2.5}
                      fill={recent ? 'var(--crimson-600)' : 'var(--saffron-600)'}
                      fillOpacity={recent ? 0.9 : 0.55}
                    />
                  );
                })}
              </svg>
              <p className="t-meta mt-2">Red: last 24 hours · amber: earlier this week.</p>
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
              {days.length > 0 && (
                <section>
                  <h2 className="t-eyebrow mb-4">Per day</h2>
                  <ul className="space-y-2">
                    {days.map(([day, n]) => (
                      <li key={day} className="flex items-center gap-3 text-sm">
                        <span className="w-16 shrink-0 text-[var(--ink-700)]">{dayLabel(day)}</span>
                        <span className="h-2.5 rounded-full bg-[var(--saffron-600)]" style={{ width: `${Math.max(2, (n / maxDay) * 100)}%`, maxWidth: 'calc(100% - 7rem)' }} />
                        <span className="text-[var(--ink-900)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{n}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="t-meta mt-2">The oldest and newest days are partial.</p>
                </section>
              )}
              {topPlaces.length > 0 && (
                <section>
                  <h2 className="t-eyebrow mb-4">Nearest town</h2>
                  <ul className="space-y-1.5 text-sm">
                    {topPlaces.map(([name, n]) => (
                      <li key={name} className="flex justify-between border-b border-[var(--ink-100)] pb-1.5">
                        <span className="text-[var(--ink-700)]">near {name}</span>
                        <span className="text-[var(--ink-900)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{n}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            {historyPoints.length >= 14 && (
              <section>
                <h2 className="t-eyebrow mb-4">Daily count · since we started recording</h2>
                <TrendBlock title="Fire hotspots inside Nepal per day" unit="" points={historyPoints} decimals={0} higherIsWorse />
              </section>
            )}

            {hotspots.length > 0 && (
              <section>
                <h2 className="t-eyebrow mb-4">Latest detections</h2>
                <ul className="space-y-2 max-w-2xl">
                  {hotspots.slice(0, 15).map((h, i) => (
                    <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm border-b border-[var(--ink-100)] pb-2">
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${h.lat}&mlon=${h.lon}#map=12/${h.lat}/${h.lon}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--ink-900)] underline underline-offset-4 decoration-[var(--ink-300)]"
                      >
                        {h.near ? `${h.near.km} km from ${h.near.name}` : `${h.lat.toFixed(2)}, ${h.lon.toFixed(2)}`}
                      </a>
                      <span className="t-meta">
                        {new Date(h.timeMs).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kathmandu' })} NPT
                        {' '}· {h.night ? 'night' : 'day'} pass · {h.frp.toFixed(1)} MW
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        <section>
          <SourceLine
            slug="fires"
            note="A hotspot is a ~375 m satellite pixel with a heat anomaly: forest fires, but also crop-residue burning, brick kilns and industrial heat. MW = fire radiative power. We acknowledge the use of data from LANCE FIRMS operated by NASA's Earth Science Data and Information System (ESDIS)."
          />
        </section>
      </div>
    </main>
  );
}
