import type { Metadata } from 'next';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNumbersFresh, type NumbersSnapshot } from '@/lib/db/queries/daily';
import { getHistory } from '@/lib/db/queries/open-data';
import { TrendBlock, dayLabel } from '@/components/data/trend-svg';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  title: 'Gold & Silver Price in Nepal Today — OnNepal Data',
  description: 'Today\'s fine gold (छापावाल) and silver price per tola in Nepal, published by FENEGOSIDA, with the accumulated trend. Nepal open data.',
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
    getHistory(db, 'gold', 90).catch((e) => { console.error('[data/gold] history failed', e); return []; }),
  ]);
  const gold = snap?.numbers.gold ?? null;

  const goldPoints = history
    .filter((h) => typeof h.payload.tola === 'number')
    .map((h) => ({ label: dayLabel(h.day), value: h.payload.tola as number }));

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Gold & silver</div>
        <h1 className="page-hero-title">Gold, <em>per tola.</em></h1>
        <p className="page-hero-sub">
          The price every wedding season runs on — fine gold (छापावाल) and silver per tola,
          as published by Nepal&rsquo;s gold and silver dealers&rsquo; federation.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-14">
        {gold && (
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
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
          </section>
        )}

        {goldPoints.length >= 2 && (
          <section>
            <h2 className="t-eyebrow mb-4">Trend · since we started recording</h2>
            <TrendBlock title="Fine gold per tola" unit="रू" points={goldPoints} decimals={0} />
          </section>
        )}

        <section>
          <SourceLine slug="gold" note="Prices change through the day in the bazaar — verify with your dealer before buying." />
        </section>
      </div>
    </main>
  );
}
