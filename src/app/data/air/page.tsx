import type { Metadata } from 'next';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNumbersFresh, type NumbersSnapshot } from '@/lib/db/queries/daily';
import { getHistory } from '@/lib/db/queries/open-data';
import { aqiLabel } from '@/lib/nepal-data';
import { TrendBlock, dayLabel } from '@/components/data/trend-svg';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  title: 'Kathmandu Air Quality & Weather Today — OnNepal Data',
  description: 'Kathmandu US AQI, PM2.5 and temperature right now, with the accumulated daily trend. Nepal open data via Open-Meteo (CC BY 4.0).',
};

export const revalidate = 300;

export default async function AirPage() {
  const now = new Date();
  const db = getDb(getD1Database());
  const [snap, history] = await Promise.all([
    getNumbersFresh(db, now).catch((e) => { console.error('[data/air] numbers failed', e); return null as NumbersSnapshot | null; }),
    getHistory(db, 'air', 90).catch((e) => { console.error('[data/air] history failed', e); return []; }),
  ]);
  const k = snap?.numbers.kathmandu ?? null;
  const a = k ? aqiLabel(k.aqi) : null;

  const aqiPoints = history
    .filter((h) => typeof h.payload.aqi === 'number')
    .map((h) => ({ label: dayLabel(h.day), value: h.payload.aqi as number }));

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Air & weather</div>
        <h1 className="page-hero-title">Kathmandu&rsquo;s <em>air, now.</em></h1>
        <p className="page-hero-sub">
          US AQI, PM2.5 and temperature for the valley — the number that decides whether
          it&rsquo;s a morning-walk day or a mask day.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-14">
        {k && a && (
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl">
            <div className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6">
              <div className="t-meta">US AQI</div>
              <div className="t-display mt-1" style={{ fontSize: 36 }}>{k.aqi}</div>
              <div className="t-meta mt-1">{a.label}</div>
            </div>
            <div className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6">
              <div className="t-meta">PM2.5</div>
              <div className="t-display mt-1" style={{ fontSize: 36 }}>{k.pm25}</div>
              <div className="t-meta mt-1">µg/m³</div>
            </div>
            <div className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6">
              <div className="t-meta">Temperature</div>
              <div className="t-display mt-1" style={{ fontSize: 36 }}>{k.tempC}°C</div>
              <div className="t-meta mt-1">Kathmandu</div>
            </div>
          </section>
        )}

        {aqiPoints.length >= 2 && (
          <section>
            <h2 className="t-eyebrow mb-4">Daily AQI · since we started recording</h2>
            <TrendBlock title="Kathmandu US AQI (daily reading)" unit="" points={aqiPoints} decimals={0} />
          </section>
        )}

        <section>
          <SourceLine slug="air" note="Readings for the Kathmandu city coordinates; local microclimates vary." />
        </section>
      </div>
    </main>
  );
}
