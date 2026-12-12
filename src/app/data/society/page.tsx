import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getSocietyForPage, type EconomySnapshot } from '@/lib/db/queries/open-data';
import { INDICATOR_CHART, SOCIETY_GROUPS, WB_SOCIETY, formatIndicator, withCurrentDefs, type Indicator } from '@/lib/open-data-extra';
import { TrendBlock } from '@/components/data/trend-svg';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/data/society' },
  title: 'Nepal in Numbers: Health, Schools, Work and Land Since 2000',
  description: 'Child and maternal deaths, births per woman, literacy, school enrolment, drinking water and sanitation, women in work, migration, forest, energy and carbon dioxide in Nepal since 2000, from the World Bank World Development Indicators (CC BY 4.0).',
};

export const revalidate = 3600;

function IndicatorCard({ ind }: { ind: Indicator }) {
  const c = INDICATOR_CHART[ind.unit];
  const last = ind.series[ind.series.length - 1];
  return (
    <div>
      <TrendBlock
        title={`${ind.label}${c.suffix ? ` · ${c.suffix}` : ''}`}
        unit={c.prefix}
        points={ind.series.map((p) => ({ label: String(p.year), value: p.value * c.scale, x: p.year }))}
        xLabel="Year"
        decimals={c.decimals}
        higherIsWorse={ind.better === 'lower'}
        neutral={!ind.better}
      />
      <p className="t-meta mt-2">
        {last.year}: {formatIndicator(ind.unit, last.value)}{ind.note ? ` · ${ind.note}` : ''} · {ind.id}
      </p>
    </div>
  );
}

export default async function SocietyPage() {
  const now = new Date();
  const db = getDb(getD1Database());
  const snap = await getSocietyForPage(db, now).catch((e) => {
    console.error('[data/society] failed', e);
    return null as EconomySnapshot | null;
  });
  const indicators = withCurrentDefs(snap?.indicators ?? [], WB_SOCIETY);
  const child = indicators.find((i) => i.id === 'SH.DYN.MORT');
  const then = child?.series[0];
  const latest = child?.series[child.series.length - 1];

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Health, schools, land</div>
        <h1 className="page-hero-title">A generation, <em>measured.</em></h1>
        <p className="page-hero-sub">
          How life in Nepal has changed since 2000, in the World Bank&rsquo;s development indicators
          {then && latest
            ? `: at the death rates of ${then.year}, ${Math.round(then.value)} of every 1,000 babies born would have died before the age of five; at those of ${latest.year}, ${Math.round(latest.value)}.`
            : '.'}
        </p>
        <p className="mt-4">
          <Link href="/data/economy" className="t-meta underline underline-offset-4 text-[var(--accent)]">The economy, year by year →</Link>
        </p>
      </div>

      <div className="page-shell pb-24 space-y-14">
        {indicators.length === 0 ? (
          <p className="text-[var(--ink-500)]">The indicators couldn&rsquo;t be loaded right now. Try again in a few minutes.</p>
        ) : (
          SOCIETY_GROUPS.map((group) => {
            const inGroup = indicators.filter((i) => i.group === group);
            if (inGroup.length === 0) return null;
            return (
              <section key={group} aria-labelledby={`society-${group.replace(/\W+/g, '-').toLowerCase()}`}>
                <h2 id={`society-${group.replace(/\W+/g, '-').toLowerCase()}`} className="t-display mb-5" style={{ fontSize: 26 }}>{group}</h2>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-10">
                  {inGroup.map((ind) => <IndicatorCard key={ind.id} ind={ind} />)}
                </div>
              </section>
            );
          })
        )}

        <section>
          <SourceLine
            slug="society"
            note="Annual figures; several are estimates modelled by UN agencies, and recent years are revised. Green and red mark a change only where the better direction is not in dispute; the rest are left plain. Labels and notes are OnNepal's plain wording of the World Bank's definitions; each chart names its WDI series code, where the full definition is. Years with no figure are left as gaps in the line, not filled in."
          />
        </section>
      </div>
    </main>
  );
}
