import type { Metadata } from 'next';
import { goldSummaryNe } from '@/lib/nepali-summary';
import { bsToday } from '@/lib/bs-date';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNumbersFresh, type NumbersSnapshot } from '@/lib/db/queries/daily';
import { getGoldHistoryFresh } from '@/lib/db/queries/open-data';
import type { GoldHistoryPoint } from '@/lib/nepal-data';
import { TrendBlock, dayLabel } from '@/components/data/trend-svg';
import { SourceLine } from '@/components/data/source-line';
import { GoldCalculator } from '@/components/data/gold-calculator';
import { commonWeights } from '@/lib/gold-weight';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/data/gold' },
  title: 'Gold & Silver Price in Nepal Today (आजको सुनचाँदीको भाउ)',
  description: 'Today\'s fine gold (छापावाल) and silver price per tola in Nepal, published by FENEGOSIDA, with the 3-month daily trend. Nepal open data.',
};

export const revalidate = 300;

function fmtNpr(n: number): string {
  return n.toLocaleString('en-IN');
}

export default async function GoldPage() {
  const now = new Date();
  const db = getDb(getD1Database());
  const [snap, history] = await Promise.all([
    getNumbersFresh(db, now).catch((e) => { console.error('[data/gold] numbers failed', e); return null as NumbersSnapshot | null; }),
    getGoldHistoryFresh(db, now).catch((e) => { console.error('[data/gold] history failed', e); return [] as GoldHistoryPoint[]; }),
  ]);

  // Prefer the live snapshot; fall back to the latest published day in the
  // federation's own history so a flaky "today" call never blanks the page.
  const latest = history.length ? history[history.length - 1] : null;
  const gold = snap?.numbers.gold
    ?? (latest ? { fineGoldTola: latest.tola, silverTola: latest.silver } : null);
  const asOf = snap?.numbers.gold ? null : latest?.day ?? null;
  // The Nepali sentence carries today's Nepali date only when the figure is today's.
  const summaryNe = goldSummaryNe(gold, asOf ? null : bsToday(now)?.np ?? null);

  const goldPoints = history.map((h) => ({ label: dayLabel(h.day), value: h.tola }));
  const silverPoints = history
    .filter((h) => h.silver !== null)
    .map((h) => ({ label: dayLabel(h.day), value: h.silver as number }));

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Gold & silver</div>
        <h1 className="page-hero-title">Gold and silver, per tola</h1>
        <p className="page-hero-sub">
          The price every wedding season runs on — fine gold (छापावाल) and silver per tola,
          as published by Nepal&rsquo;s gold and silver dealers&rsquo; federation.
        </p>
        {summaryNe && <p className="page-hero-ne t-deva" lang="ne">{summaryNe}</p>}
      </div>

      <div className="page-shell pb-24 space-y-14">
        {gold ? (
          <section>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
              <div className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6">
                <div className="t-meta">Fine gold · per tola</div>
                <div className="t-display mt-1" style={{ fontSize: 36 }}>रू {fmtNpr(gold.fineGoldTola)}</div>
              </div>
              {gold.silverTola && (
                <div className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6">
                  <div className="t-meta">Silver · per tola</div>
                  <div className="t-display mt-1" style={{ fontSize: 36 }}>रू {fmtNpr(gold.silverTola)}</div>
                </div>
              )}
            </div>
            {asOf && <p className="t-meta mt-3">As published for {dayLabel(asOf)} — today&rsquo;s rate is still being fetched.</p>}
          </section>
        ) : (
          <section className="rounded-[var(--r-lg)] border-2 border-dashed border-[var(--ink-200)] p-8 max-w-xl">
            <h2 className="t-display" style={{ fontSize: 22 }}>Today&rsquo;s rate is temporarily unavailable</h2>
            <p className="text-[var(--ink-500)] mt-2">
              We couldn&rsquo;t reach the federation&rsquo;s rate feed just now. Check back shortly,
              or see the official rate at{' '}
              <a href="https://www.fenegosida.org" target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] underline underline-offset-4">fenegosida.org</a>.
            </p>
          </section>
        )}

        {gold && (
          <section id="by-weight" aria-labelledby="by-weight-title" className="max-w-2xl">
            <h2 id="by-weight-title" className="t-display mb-4" style={{ fontSize: 24 }}>By weight</h2>
            <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)] mb-6">
              <table className="w-full text-sm" style={{ minWidth: 320 }}>
                <caption className="sr-only">The price of common weights of gold and silver at today&rsquo;s rate</caption>
                <thead>
                  <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)]">
                    <th scope="col" className="t-meta font-normal px-4 py-2.5">Weight</th>
                    <th scope="col" className="t-meta font-normal px-4 py-2.5 text-right">Fine gold (रू)</th>
                    {gold.silverTola ? <th scope="col" className="t-meta font-normal px-4 py-2.5 text-right">Silver (रू)</th> : null}
                  </tr>
                </thead>
                <tbody style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {commonWeights(gold.fineGoldTola).map((row, i) => (
                    <tr key={row.label} className="border-b border-[var(--ink-100)] last:border-b-0">
                      <th scope="row" className="px-4 py-2.5 text-left font-medium text-[var(--ink-900)]">{row.label}</th>
                      <td className="px-4 py-2.5 text-right text-[var(--ink-900)]">{fmtNpr(row.rupees)}</td>
                      {gold.silverTola ? <td className="px-4 py-2.5 text-right text-[var(--ink-700)]">{fmtNpr(commonWeights(gold.silverTola)[i]?.rupees ?? 0)}</td> : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <GoldCalculator goldPerTola={gold.fineGoldTola} silverPerTola={gold.silverTola ?? null} />
          </section>
        )}

        {goldPoints.length >= 2 && (
          <section className="space-y-6">
            <h2 className="t-eyebrow">Daily trend · last 3 months</h2>
            <TrendBlock title="Fine gold per tola" unit="रू" points={goldPoints} decimals={0} />
            {silverPoints.length >= 2 && (
              <TrendBlock title="Silver per tola" unit="रू" points={silverPoints} decimals={0} />
            )}
          </section>
        )}

        <section>
          <SourceLine slug="gold" note="Prices change through the day in the bazaar — verify with your dealer before buying." />
        </section>
      </div>
    </main>
  );
}
