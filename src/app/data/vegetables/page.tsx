import type { Metadata } from 'next';
import { vegSummaryNe } from '@/lib/nepali-summary';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getKalimatiFresh, getHistory, historyKeyForStaple, type KalimatiSnapshot } from '@/lib/db/queries/open-data';
import { SourceLine } from '@/components/data/source-line';
import { VegFinder } from '@/components/data/veg-finder';
import { VEG_NAMES_NOTE, vegEnglish, vegUnit } from '@/lib/veg-names';
import { TrendBlock, dayLabel } from '@/components/data/trend-svg';
import { HEADLINE_STAPLES, type VegPrice } from '@/lib/open-data';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/data/vegetables' },
  title: 'Kalimati Vegetable Prices Today (आजको तरकारीको भाउ)',
  description:
    'Today\'s wholesale vegetable and fruit prices at Kalimati market, Kathmandu — tomato, potato, onion and 100+ commodities with min/max/average. Nepal open data.',
};

export const revalidate = 300;

function Price({ n }: { n: number }) {
  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>रू {n.toFixed(0)}</span>;
}

function PriceTable({ rows }: { rows: VegPrice[] }) {
  return (
    <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]">
      <table className="w-full text-sm" style={{ minWidth: 520 }}>
        <thead>
          <tr className="text-left border-b border-[var(--ink-200)]">
            <th className="t-meta font-normal px-4 py-3">Commodity · कृषि उपज</th>
            <th className="t-meta font-normal px-4 py-3">Unit</th>
            <th className="t-meta font-normal px-4 py-3 text-right">Min</th>
            <th className="t-meta font-normal px-4 py-3 text-right">Avg</th>
            <th className="t-meta font-normal px-4 py-3 text-right">Max</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-b border-[var(--ink-100)] last:border-b-0">
              <td className="px-4 py-2.5">
                {r.nameEn && <span className="font-medium text-[var(--ink-900)]">{vegEnglish(r.name) ?? r.nameEn}</span>}
                <span className={`t-deva ${r.nameEn ? 't-meta ml-2' : 'text-[var(--ink-900)]'}`}>{r.name}</span>
              </td>
              <td className="px-4 py-2.5 text-[var(--ink-700)]">{vegUnit(r.unit) ?? <span className="t-deva" lang="ne">{r.unit}</span>}</td>
              <td className="px-4 py-2.5 text-right text-[var(--ink-700)]"><Price n={r.min} /></td>
              <td className="px-4 py-2.5 text-right text-[var(--ink-900)] font-medium"><Price n={r.avg} /></td>
              <td className="px-4 py-2.5 text-right text-[var(--ink-700)]"><Price n={r.max} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function VegetablesPage() {
  const now = new Date();
  const db = getDb(getD1Database());
  const TREND_STAPLES = Object.values(HEADLINE_STAPLES);
  const [snap, ...stapleHistories] = await Promise.all([
    getKalimatiFresh(db, now).catch((e) => {
      console.error('[data/vegetables] failed', e);
      return null as KalimatiSnapshot | null;
    }),
    ...TREND_STAPLES.map((en) =>
      getHistory(db, historyKeyForStaple(en), 90).catch((e) => {
        console.error('[data/vegetables] history failed', e);
        return [] as Awaited<ReturnType<typeof getHistory>>;
      }),
    ),
  ]);
  const trends = TREND_STAPLES.map((en, i) => ({
    en,
    points: stapleHistories[i]
      .filter((h) => typeof h.payload.avg === 'number')
      .map((h) => ({ label: dayLabel(h.day), value: h.payload.avg as number })),
  })).filter((t) => t.points.length >= 2);

  const rows = snap?.rows ?? [];
  const staples = rows.filter((r) => r.nameEn);
  const summaryNe = vegSummaryNe(rows);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Vegetable prices</div>
        <h1 className="page-hero-title">What the <em>bazaar</em> costs today.</h1>
        <p className="page-hero-sub">
          Wholesale prices at Kalimati — the market that sets the tone for vegetable prices
          across Kathmandu. Updated daily by the market development board.
        </p>
        {summaryNe && <p className="page-hero-ne t-deva" lang="ne">{summaryNe}</p>}
        {snap && (
          <p className="t-meta mt-4">
            {rows.length} commodities · fetched {new Date(snap.fetchedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kathmandu' })} NPT
          </p>
        )}
      </div>

      <div className="page-shell pb-24 space-y-12">
        {staples.length > 0 && (
          <section>
            <h2 className="t-eyebrow mb-4">Staples</h2>
            <PriceTable rows={staples} />
            <SourceLine slug="vegetables" note="Wholesale prices — retail runs higher." />
          </section>
        )}

        {trends.length > 0 && (
          <section className="space-y-6">
            <h2 className="t-eyebrow">Staple trends · wholesale average</h2>
            {trends.map((t) => (
              <TrendBlock key={t.en} title={`${t.en} · avg per unit`} unit="रू" points={t.points} decimals={0} />
            ))}
          </section>
        )}

        {rows.length > 0 && (
          <section aria-labelledby="veg-all">
            <h2 id="veg-all" className="t-eyebrow mb-4">All {rows.length} commodities</h2>
            <VegFinder rows={rows.map((r) => ({ name: r.name, en: vegEnglish(r.name), unit: r.unit, unitEn: vegUnit(r.unit), min: r.min, max: r.max, avg: r.avg, staple: Boolean(r.nameEn) }))} />
            <p className="t-meta mt-3">{VEG_NAMES_NOTE}</p>
          </section>
        )}

        {rows.length === 0 && (
          <p className="text-[var(--ink-500)]">
            Today&rsquo;s table hasn&rsquo;t been fetched yet — check back shortly, or read the
            source directly at kalimatimarket.gov.np.
          </p>
        )}
      </div>
    </main>
  );
}
