import type { Metadata } from 'next';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNumbersFresh, type NumbersSnapshot } from '@/lib/db/queries/daily';
import { getAirHistoryFresh } from '@/lib/db/queries/open-data';
import { aqiLabel } from '@/lib/nepal-data';
import { weatherLabel, type AirHistoryPoint } from '@/lib/open-data';
import { TrendBlock, dayLabel } from '@/components/data/trend-svg';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  title: 'Kathmandu Air Quality & Weather Today — OnNepal Data',
  description: 'Kathmandu US AQI, PM2.5 and temperature right now, with three months of daily averages. Nepal open data via Open-Meteo (CC BY 4.0).',
};

export const revalidate = 300;

/** WHO 2021 air-quality guideline: 24-hour mean PM2.5, µg/m³. */
const WHO_PM25_24H = 15;

const TONE_INK: Record<'good' | 'moderate' | 'bad', string> = {
  good: 'var(--evergreen-600)',
  moderate: 'var(--saffron-600)',
  bad: 'var(--crimson-600)',
};

export default async function AirPage() {
  const now = new Date();
  const db = getDb(getD1Database());
  const [snap, history] = await Promise.all([
    getNumbersFresh(db, now).catch((e) => { console.error('[data/air] numbers failed', e); return null as NumbersSnapshot | null; }),
    getAirHistoryFresh(db, now).catch((e) => { console.error('[data/air] history failed', e); return [] as AirHistoryPoint[]; }),
  ]);
  const k = snap?.numbers.kathmandu ?? null;
  const a = k ? aqiLabel(k.aqi) : null;
  const whoMultiple = k ? k.pm25 / WHO_PM25_24H : 0;

  const aqiPoints = history.map((h) => ({ label: dayLabel(h.day), value: h.aqi }));
  const pmPoints = history.map((h) => ({ label: dayLabel(h.day), value: h.pm25 }));
  const daysOverWho = history.filter((h) => h.pm25 > WHO_PM25_24H).length;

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
        {k && a ? (
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl">
            <div className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6">
              <div className="t-meta">US AQI</div>
              <div className="t-display mt-1" style={{ fontSize: 36 }}>{k.aqi}</div>
              <div className="mt-1 text-sm font-medium" style={{ color: TONE_INK[a.tone] }}>{a.label}</div>
            </div>
            <div className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6">
              <div className="t-meta">PM2.5 · µg/m³</div>
              <div className="t-display mt-1" style={{ fontSize: 36 }}>{k.pm25}</div>
              <div className="t-meta mt-1">
                {whoMultiple > 1 ? `${whoMultiple.toFixed(1)}× WHO 24-h guideline` : 'Within WHO 24-h guideline'}
              </div>
            </div>
            <div className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6">
              <div className="t-meta">Temperature</div>
              <div className="t-display mt-1" style={{ fontSize: 36 }}>{k.tempC}°C</div>
              <div className="t-meta mt-1">{weatherLabel(k.weatherCode)} · Kathmandu</div>
            </div>
          </section>
        ) : (
          <p className="text-[var(--ink-500)]">Current readings are unavailable right now — the source didn&rsquo;t respond. Try again in a few minutes.</p>
        )}

        {aqiPoints.length >= 2 && (
          <section className="space-y-6">
            <div>
              <h2 className="t-eyebrow mb-2">Daily average · last {history.length} days</h2>
              <p className="text-[var(--ink-700)] max-w-2xl">
                PM2.5 averaged above the WHO 24-hour guideline ({WHO_PM25_24H} µg/m³) on{' '}
                <strong>{daysOverWho} of {history.length}</strong> days.
              </p>
            </div>
            <TrendBlock title="Kathmandu US AQI · daily average" unit="" points={aqiPoints} decimals={0} higherIsWorse />
            <TrendBlock title="Kathmandu PM2.5 · daily average, µg/m³" unit="" points={pmPoints} decimals={1} higherIsWorse />
          </section>
        )}

        <section>
          <SourceLine
            slug="air"
            note="Modelled readings for the Kathmandu city coordinates (CAMS via Open-Meteo); local microclimates and street-level monitors vary. Daily figures are means of hourly values in Nepal time."
          />
        </section>
      </div>
    </main>
  );
}
