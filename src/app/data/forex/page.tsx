import type { Metadata } from 'next';
import { forexSummaryNe } from '@/lib/nepali-summary';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNumbersFresh, type NumbersSnapshot } from '@/lib/db/queries/daily';
import { getForexDays } from '@/lib/db/queries/open-data';
import { currencyPath, seriesOf, withToday, type ForexDay } from '@/lib/forex-pages';
import { TrendBlock, dayLabel } from '@/components/data/trend-svg';
import { SourceLine } from '@/components/data/source-line';
import { ForexConverter } from '@/components/data/forex-converter';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/data/forex' },
  title: 'Nepal Exchange Rates Today: Dollar, Rupee and More (आजको विनिमय दर)',
  description:
    'Today\'s official NRB exchange rates for USD, GBP, EUR, AUD, CAD, AED, SAR, QAR, MYR, KRW, JPY, INR with 30-day trends. Nepal open data.',
};

export const revalidate = 300;

const TABLE_ORDER = ['USD', 'GBP', 'EUR', 'AUD', 'CAD', 'AED', 'SAR', 'QAR', 'KWD', 'OMR', 'BHD', 'SGD', 'HKD', 'KRW', 'JPY', 'MYR', 'INR'];
const TREND_CURRENCIES = ['USD', 'GBP', 'AUD'];

export default async function ForexPage() {
  const now = new Date();
  const db = getDb(getD1Database());

  // The trends come from the days the site keeps, not from asking the bank while the page waits.
  const [snap, stored] = await Promise.all([
    getNumbersFresh(db, now).catch((e) => { console.error('[data/forex] numbers failed', e); return null as NumbersSnapshot | null; }),
    getForexDays(db).catch((e) => { console.error('[data/forex] days failed', e); return [] as ForexDay[]; }),
  ]);

  const forex = snap?.numbers.forex ?? null;
  const days = withToday(stored, forex);
  const histories = TREND_CURRENCIES.map((c) => seriesOf(days, c).slice(-31));
  const bySym = forex ? new Map(forex.rates.map((r) => [r.iso3, r])) : null;
  const summaryNe = forexSummaryNe(forex?.rates);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Exchange rates</div>
        <h1 className="page-hero-title">The rupee, <em>today.</em></h1>
        <p className="page-hero-sub">
          Nepal Rastra Bank&rsquo;s official reference rates{forex ? ` for ${forex.date}` : ''} and
          the month&rsquo;s trend. The benchmark — what any remitter&rsquo;s quote should be
          compared against.
        </p>
        {summaryNe && <p className="page-hero-ne t-deva" lang="ne">{summaryNe}</p>}
      </div>

      <div className="page-shell pb-24 space-y-14">
        {forex && bySym && (
          <section id="convert" aria-labelledby="convert-title" className="max-w-2xl">
            <h2 id="convert-title" className="t-display mb-4" style={{ fontSize: 24 }}>Convert</h2>
            <ForexConverter rates={TABLE_ORDER.flatMap((sym) => { const r = bySym.get(sym); return r ? [r] : []; })} rateDate={forex.date} />
          </section>
        )}

        <section className="space-y-6">
          <h2 className="t-eyebrow">30-day trends · NRB sell</h2>
          {TREND_CURRENCIES.map((c, i) => {
            const h = histories[i] ?? [];
            if (h.length < 2) return null;
            return (
              <TrendBlock
                key={c}
                title={`${c} 1 → NPR · NRB sell`}
                unit="रू"
                points={h.map((p) => ({ label: dayLabel(p.date), value: p.sell }))}
              />
            );
          })}
        </section>

        {forex && bySym && (
          <section>
            <h2 className="t-eyebrow mb-4">All tracked rates</h2>
            <p className="t-meta mb-3">Each currency has a page of its own, with round amounts and its rate day by day.</p>
            <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]">
              <table className="w-full text-sm" style={{ minWidth: 480 }}>
                <thead>
                  <tr className="text-left border-b border-[var(--ink-200)]">
                    <th className="t-meta font-normal px-4 py-3">Currency</th>
                    <th className="t-meta font-normal px-4 py-3 text-right">Unit</th>
                    <th className="t-meta font-normal px-4 py-3 text-right">NRB buy (रू)</th>
                    <th className="t-meta font-normal px-4 py-3 text-right">NRB sell (रू)</th>
                  </tr>
                </thead>
                <tbody>
                  {TABLE_ORDER.map((sym) => {
                    const r = bySym.get(sym);
                    if (!r) return null;
                    return (
                      <tr key={sym} className="border-b border-[var(--ink-100)] last:border-b-0">
                        <td className="px-4 py-3">
                          <Link href={currencyPath(sym) ?? '/data/forex'} className="font-medium text-[var(--ink-900)] underline underline-offset-4 decoration-[var(--ink-200)] hover:decoration-[var(--accent)]">{sym}</Link>
                          <span className="t-meta ml-2">{r.name}</span>
                        </td>
                        <td className="px-4 py-3 text-right text-[var(--ink-700)]">{r.unit}</td>
                        <td className="px-4 py-3 text-right text-[var(--ink-900)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{r.buy.toFixed(2)}</td>
                        <td className="px-4 py-3 text-right text-[var(--ink-900)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{r.sell.toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section>
          <SourceLine slug="forex" note="Reference rates, not what any one service pays — verify with the source before acting on it." />
        </section>

        <section className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-8">
          <h2 className="t-display" style={{ fontSize: 22 }}>Sending money home?</h2>
          <p className="text-[var(--ink-700)] mt-2 max-w-2xl">
            Compare the <strong>rupees that arrive</strong>, not the fee — and never hundi.
            Our guide walks through comparing banks, apps, and remittance companies.
          </p>
          <div className="flex gap-3 mt-5">
            <Link href="/voices/sending-money-home-comparing-remittance" className="btn btn-primary">The remittance guide →</Link>
            <Link href="/diaspora" className="btn btn-ghost">Diaspora hub</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
