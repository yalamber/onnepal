import type { Metadata } from 'next';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getEconomyForPage, type EconomySnapshot } from '@/lib/db/queries/open-data';
import { formatIndicator, type Indicator, type IndicatorUnit } from '@/lib/open-data-extra';
import { TrendBlock } from '@/components/data/trend-svg';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  title: 'Nepal Economy in Numbers — GDP, Inflation, Remittances — OnNepal Data',
  description: 'Nepal GDP, growth, inflation, remittances, population, electricity and internet access since 2000, from the World Bank World Development Indicators (CC BY 4.0).',
};

export const revalidate = 3600;

/** How each unit is charted: scale, prefix, title suffix, decimals. */
const CHART: Record<IndicatorUnit, { scale: number; prefix: string; suffix: string; decimals: number }> = {
  'usd-bn': { scale: 1e-9, prefix: 'US$', suffix: 'billions', decimals: 1 },
  usd: { scale: 1, prefix: 'US$', suffix: '', decimals: 0 },
  pct: { scale: 1, prefix: '', suffix: '%', decimals: 1 },
  'people-m': { scale: 1e-6, prefix: '', suffix: 'millions', decimals: 2 },
  years: { scale: 1, prefix: '', suffix: 'years', decimals: 1 },
};

// A rise is bad news for these, so colour it red.
const HIGHER_IS_WORSE = new Set(['FP.CPI.TOTL.ZG', 'SL.UEM.TOTL.ZS']);

function IndicatorCard({ ind }: { ind: Indicator }) {
  const c = CHART[ind.unit];
  const last = ind.series[ind.series.length - 1];
  return (
    <div>
      <TrendBlock
        title={`${ind.label}${c.suffix ? ` · ${c.suffix}` : ''}`}
        unit={c.prefix}
        points={ind.series.map((p) => ({ label: String(p.year), value: p.value * c.scale }))}
        decimals={c.decimals}
        higherIsWorse={HIGHER_IS_WORSE.has(ind.id)}
      />
      <p className="t-meta mt-2">
        {last.year}: {formatIndicator(ind.unit, last.value)}{ind.note ? ` · ${ind.note}` : ''} · {ind.id}
      </p>
    </div>
  );
}

export default async function EconomyPage() {
  const now = new Date();
  const db = getDb(getD1Database());
  const snap = await getEconomyForPage(db, now).catch((e) => {
    console.error('[data/economy] failed', e);
    return null as EconomySnapshot | null;
  });
  const indicators = snap?.indicators ?? [];
  const remitShare = indicators.find((i) => i.id === 'BX.TRF.PWKR.DT.GD.ZS');
  const latestRemit = remitShare?.series[remitShare.series.length - 1];

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Economy</div>
        <h1 className="page-hero-title">The long view, <em>year by year.</em></h1>
        <p className="page-hero-sub">
          Nepal since 2000 in the World Bank&rsquo;s development indicators
          {latestRemit
            ? ` — including the number that shapes everything: remittances worth ${latestRemit.value.toFixed(0)}% of GDP in ${latestRemit.year}.`
            : '.'}
        </p>
      </div>

      <div className="page-shell pb-24 space-y-10">
        {indicators.length === 0 ? (
          <p className="text-[var(--ink-500)]">The indicators couldn&rsquo;t be loaded right now. Try again in a few minutes.</p>
        ) : (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-10">
            {indicators.map((ind) => <IndicatorCard key={ind.id} ind={ind} />)}
          </section>
        )}

        <section>
          <SourceLine
            slug="economy"
            note="Annual figures; the latest year is often a preliminary estimate and gets revised. Each chart names its WDI series code."
          />
        </section>
      </div>
    </main>
  );
}
