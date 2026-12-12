import type { Metadata } from 'next';
import { fuelSummaryNe } from '@/lib/nepali-summary';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getFuelFresh, type FuelSnapshot } from '@/lib/db/queries/open-data';
import { FUEL_KEYS, FUEL_LABELS, type FuelKey, type FuelPrices } from '@/lib/open-data-extra';
import { dayLabel } from '@/components/data/trend-svg';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/data/fuel' },
  title: 'Petrol, Diesel & LPG Prices in Nepal Today (पेट्रोल, डिजेल, ग्यास)',
  description: 'Nepal Oil Corporation retail fuel prices — petrol, diesel, kerosene, LP gas and jet fuel — for Kathmandu and every depot, with each price revision. Nepal open data.',
};

export const revalidate = 300;

const rs = (v: number | undefined) =>
  v == null ? '—' : `रू ${v.toLocaleString('en-IN', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/** Columns that actually have data somewhere in the table. */
function presentKeys(rows: FuelPrices[]): FuelKey[] {
  return FUEL_KEYS.filter((k) => rows.some((r) => r[k] != null));
}

export default async function FuelPage() {
  const now = new Date();
  const db = getDb(getD1Database());
  const snap = await getFuelFresh(db, now).catch((e) => {
    console.error('[data/fuel] failed', e);
    return null as FuelSnapshot | null;
  });
  const ktm = snap?.depots.find((d) => d.depot === 'Kathmandu')?.prices ?? null;
  const summaryNe = fuelSummaryNe(ktm);
  // Latest date any Kathmandu price actually moved (re-posts don't count).
  const lastChange = snap?.revisions.find((r) => r.changed.length > 0)?.date ?? snap?.revisions[0]?.date ?? null;
  const depotKeys = presentKeys(snap?.depots.map((d) => d.prices) ?? []);
  const revKeys = presentKeys(snap?.revisions.map((r) => r.prices) ?? []).filter((k) => k !== 'atf');

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Fuel prices</div>
        <h1 className="page-hero-title">What a litre <em>costs.</em></h1>
        <p className="page-hero-sub">
          Nepal Oil Corporation&rsquo;s retail prices — the state monopoly sets them, revises them
          (often twice a month), and prices differ slightly by depot.
        </p>
        {summaryNe && <p className="page-hero-ne t-deva" lang="ne">{summaryNe}</p>}
      </div>

      <div className="page-shell pb-24 space-y-14">
        {!snap ? (
          <p className="text-[var(--ink-500)]">Fuel prices couldn&rsquo;t be loaded right now. Try again in a few minutes.</p>
        ) : (
          <>
            {ktm && (
              <section>
                <h2 className="t-eyebrow mb-4">
                  Kathmandu{lastChange ? ` · unchanged since ${longDate(lastChange)}` : ''}
                  {snap.effectiveDate && snap.effectiveDate !== lastChange ? ` · confirmed by NOC ${longDate(snap.effectiveDate)}` : ''}
                </h2>
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  {FUEL_KEYS.filter((k) => ktm[k] != null).map((k) => (
                    <div key={k} className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-5">
                      <div className="t-meta">{FUEL_LABELS[k].en} <span className="t-deva">{FUEL_LABELS[k].ne}</span></div>
                      <div className="t-display mt-1" style={{ fontSize: 30 }}>{rs(ktm[k])}</div>
                      <div className="t-meta mt-1">per {FUEL_LABELS[k].unit}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {snap.revisions.length > 1 && (
              <section>
                <h2 className="t-eyebrow mb-4">Kathmandu price revisions</h2>
                <div className="overflow-x-auto rounded-[var(--r-lg)] border border-[var(--ink-200)]">
                  <table className="w-full text-sm" style={{ minWidth: 420 }}>
                    <thead>
                      <tr className="text-left border-b border-[var(--ink-200)]">
                        <th className="t-meta font-normal py-2.5 px-4">Effective</th>
                        {revKeys.map((k) => (
                          <th key={k} className="t-meta font-normal py-2.5 px-4 text-right">{FUEL_LABELS[k].en}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {snap.revisions.map((r) => (
                        <tr key={r.date} className="border-b border-[var(--ink-100)] last:border-b-0">
                          <td className="py-2 px-4 text-[var(--ink-700)]">{dayLabel(r.date)}, {r.date.slice(0, 4)}</td>
                          {revKeys.map((k) => (
                            <td
                              key={k}
                              className={`py-2 px-4 text-right ${r.changed.includes(k) ? 'text-[var(--ink-900)] font-semibold' : 'text-[var(--ink-500)]'}`}
                              style={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {rs(r.prices[k])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="t-meta mt-2">Bold = changed on that date. Re-posts with no price change are omitted.</p>
              </section>
            )}

            {snap.depots.length > 1 && (
              <section>
                <h2 className="t-eyebrow mb-4">By depot</h2>
                <div className="overflow-x-auto rounded-[var(--r-lg)] border border-[var(--ink-200)]">
                  <table className="w-full text-sm" style={{ minWidth: 520 }}>
                    <thead>
                      <tr className="text-left border-b border-[var(--ink-200)]">
                        <th className="t-meta font-normal py-2.5 px-4">Depot</th>
                        {depotKeys.map((k) => (
                          <th key={k} className="t-meta font-normal py-2.5 px-4 text-right">{FUEL_LABELS[k].en}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {snap.depots.map((d) => (
                        <tr key={d.depot} className="border-b border-[var(--ink-100)] last:border-b-0">
                          <td className="py-2 px-4 text-[var(--ink-900)]">{d.depot}</td>
                          {depotKeys.map((k) => (
                            <td key={k} className="py-2 px-4 text-right text-[var(--ink-700)]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                              {rs(d.prices[k])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}

        <section>
          <SourceLine
            slug="fuel"
            note="Prices per litre except LP gas (per 14.2 kg cylinder). Obvious entry errors in the upstream history (a single value far off both neighbours) are dropped."
          />
        </section>
      </div>
    </main>
  );
}
