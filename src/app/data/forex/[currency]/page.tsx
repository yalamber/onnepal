import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNumbersFresh, type NumbersSnapshot } from '@/lib/db/queries/daily';
import { getForexDays } from '@/lib/db/queries/open-data';
import {
  CURRENCY_PAGES, amountRows, changeOver, currencyBySlug, dateWords, isFlat, rateStats, rupeeRows, seriesOf, unitWords, withToday,
  type ForexDay,
} from '@/lib/forex-pages';
import { currencySummaryNe } from '@/lib/nepali-summary';
import { DIASPORA_CITIES } from '@/lib/nepal-cities';
import { TrendBlock, dayLabel } from '@/components/data/trend-svg';
import { SourceLine } from '@/components/data/source-line';
import { Converter } from '@/components/city/converter';
import '../forex.css';

export const revalidate = 300;

/** The chart and the figures beside it look this far back. */
const CHART_DAYS = 90;

export async function generateMetadata({ params }: { params: Promise<{ currency: string }> }): Promise<Metadata> {
  const { currency } = await params;
  const c = currencyBySlug(currency);
  if (!c) return { title: 'Currency not found', robots: { index: false } };
  const Name = c.name[0].toUpperCase() + c.name.slice(1);
  // No figure in the title or description: a search result outlives the day's rate.
  const title = `${Name} to Nepali rupee today: ${c.iso3} to NPR rate`;
  const description = `Today's Nepal Rastra Bank rate for the ${c.name} (${c.iso3}) in Nepali rupees, buying and selling, with a converter, round amounts both ways and the rate day by day.`;
  const url = `https://onnepal.com/data/forex/${c.slug}`;
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, type: 'website' } };
}

const money = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Foreign money: grouped in thousands, not in lakhs. */
const foreign = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const plain = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const rupees = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });

export default async function CurrencyPage({ params }: { params: Promise<{ currency: string }> }) {
  const { currency } = await params;
  const c = currencyBySlug(currency);
  if (!c) notFound();
  if (currency !== c.slug) permanentRedirect(`/data/forex/${c.slug}`);

  const now = new Date();
  const db = getDb(getD1Database());
  const [snap, stored] = await Promise.all([
    getNumbersFresh(db, now).catch((e) => { console.error('[data/forex/currency] numbers failed', e); return null as NumbersSnapshot | null; }),
    getForexDays(db).catch((e) => { console.error('[data/forex/currency] days failed', e); return [] as ForexDay[]; }),
  ]);

  // Everything on the page is the latest day held, today's rates included when they were read:
  // each figure is named by its date, so a day the bank could not be reached still reads true.
  const forex = snap?.numbers.forex ?? null;
  const points = seriesOf(withToday(stored, forex), c.iso3).slice(-CHART_DAYS);
  const stats = rateStats(points);
  const latest = stats?.latest ?? null;
  const quote = latest ? { buy: latest.buy, sell: latest.sell, unit: c.unit } : null;
  const readToday = !!latest && forex?.date === latest.date && forex.rates.some((r) => r.iso3 === c.iso3 && r.unit === c.unit);
  const month = changeOver(points, 30);
  const flat = isFlat(points);
  const unit = unitWords(c, c.unit);
  const it = c.unit > 1 ? 'them' : 'it';
  const summaryNe = readToday && latest ? currencySummaryNe({ iso3: c.iso3, unit: c.unit, buy: latest.buy, sell: latest.sell }) : null;
  const cities = DIASPORA_CITIES.filter((city) => c.countries.includes(city.country));
  const Name = c.name[0].toUpperCase() + c.name.slice(1);
  const Plural = c.plural[0].toUpperCase() + c.plural.slice(1);
  const moved = (n: number) => `रू ${money(Math.abs(n))} ${n > 0 ? 'higher' : 'lower'}`;
  // The sign comes from the change itself; a percentage that rounds to nothing is left out.
  const percent = (change: number, pct: number) => (Math.abs(pct) < 0.005 ? '' : ` (${change > 0 ? '+' : '−'}${Math.abs(pct).toFixed(2)}%)`);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/data/forex">Exchange rates</Link> · {c.iso3}</div>
        <h1 className="page-hero-title">{Name} to <em>Nepali rupee.</em></h1>
        {latest ? (
          <p className="page-hero-sub">
            Nepal Rastra Bank&rsquo;s reference rate for {dateWords(latest.date)}: a bank buys {unit} at <strong>रू {money(latest.buy)}</strong> and
            sells {it} at <strong>रू {money(latest.sell)}</strong>.
            {!readToday && ' Newer rates could not be read from the bank just now: this is the latest one held here.'}
          </p>
        ) : (
          <p className="page-hero-sub">The rates could not be read from Nepal Rastra Bank just now. Please try again in a little while.</p>
        )}
        {summaryNe && <p className="page-hero-ne t-deva" lang="ne">{summaryNe}</p>}
      </div>

      <div className="page-shell pb-24 space-y-14">
        {quote && latest && (
          <section aria-labelledby="fx-convert-h" className="max-w-2xl">
            <h2 id="fx-convert-h" className="t-display mb-4" style={{ fontSize: 24 }}>Convert {c.plural} and Nepali rupees</h2>
            <Converter currency={c.iso3} quote={quote} rateDate={latest.date} />
          </section>
        )}

        {stats && latest && stats.days > 1 && (
          <section aria-labelledby="fx-moved-h">
            <h2 id="fx-moved-h" className="t-display mb-4" style={{ fontSize: 24 }}>How the rate has moved</h2>
            {flat ? (
              <p className="fx-lead">
                The rate has not moved in the last {stats.days} published days, since {dateWords(stats.from)}.
                {c.iso3 === 'INR' && ` Nepal Rastra Bank holds the Nepali rupee at a fixed rate to the Indian rupee: a bank buys ${unit} for रू ${money(latest.buy)}.`}
              </p>
            ) : (
              <>
                <p className="t-meta mb-3">The buying rate on {dateWords(latest.date)}, against the days before it.</p>
                <ul className="fx-facts">
                  {stats.previous && stats.dayChange != null && (
                    <li>
                      <span>Since {dateWords(stats.previous.date, false)}</span>
                      <strong>{stats.dayChange === 0 ? 'No change' : moved(stats.dayChange)}</strong>
                    </li>
                  )}
                  {month && (
                    <li>
                      <span>Over 30 days, since {dateWords(month.since.date, false)}</span>
                      <strong>{month.change === 0 ? 'No change' : `${moved(month.change)}${percent(month.change, month.pct)}`}</strong>
                    </li>
                  )}
                  <li>
                    <span>Highest since {dateWords(stats.from, false)}</span>
                    <strong>रू {money(stats.high.buy)}</strong>
                    <span>on {dateWords(stats.high.date, false)}</span>
                  </li>
                  <li>
                    <span>Lowest since {dateWords(stats.from, false)}</span>
                    <strong>रू {money(stats.low.buy)}</strong>
                    <span>on {dateWords(stats.low.date, false)}</span>
                  </li>
                </ul>
                <p className="t-meta mt-3">The buying rate for {unit}: what a bank pays for {it}. A higher figure means more Nepali rupees for the same {c.plural}.</p>
                <div className="mt-6">
                  <TrendBlock
                    title={`${unit} in Nepali rupees · NRB buying rate`}
                    unit="रू"
                    neutral
                    points={points.map((p) => ({ label: dayLabel(p.date), value: p.buy }))}
                  />
                </div>
              </>
            )}
          </section>
        )}

        {quote && (
          <section aria-labelledby="fx-amounts-h">
            <h2 id="fx-amounts-h" className="t-display mb-4" style={{ fontSize: 24 }}>Round amounts</h2>
            <div className="fx-tables">
              <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]">
                <table className="w-full text-sm">
                  <caption className="t-meta text-left px-4 py-3">{Plural} to Nepali rupees, at the buying rate</caption>
                  <thead>
                    <tr className="text-left border-y border-[var(--ink-200)]">
                      <th scope="col" className="t-meta font-normal px-4 py-2">{c.iso3}</th>
                      <th scope="col" className="t-meta font-normal px-4 py-2 text-right">Nepali rupees</th>
                    </tr>
                  </thead>
                  <tbody>
                    {amountRows(c, quote).map((r) => (
                      <tr key={r.amount} className="border-b border-[var(--ink-100)] last:border-b-0">
                        <th scope="row" className="px-4 py-2 font-normal text-left text-[var(--ink-700)]">{plain(r.amount)}</th>
                        <td className="px-4 py-2 text-right text-[var(--ink-900)]" style={{ fontVariantNumeric: 'tabular-nums' }}>रू {money(r.npr)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]">
                <table className="w-full text-sm">
                  <caption className="t-meta text-left px-4 py-3">Nepali rupees to {c.plural}, at the selling rate</caption>
                  <thead>
                    <tr className="text-left border-y border-[var(--ink-200)]">
                      <th scope="col" className="t-meta font-normal px-4 py-2">Nepali rupees</th>
                      <th scope="col" className="t-meta font-normal px-4 py-2 text-right">{c.iso3}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rupeeRows(quote).map((r) => (
                      <tr key={r.npr} className="border-b border-[var(--ink-100)] last:border-b-0">
                        <th scope="row" className="px-4 py-2 font-normal text-left text-[var(--ink-700)]">रू {rupees(r.npr)}</th>
                        <td className="px-4 py-2 text-right text-[var(--ink-900)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{foreign(r.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        <section aria-labelledby="fx-which-h" className="max-w-2xl">
          <h2 id="fx-which-h" className="t-display mb-3" style={{ fontSize: 24 }}>Which rate is yours</h2>
          <p className="fx-lead">
            If you hold {c.plural} and want Nepali rupees, a bank is buying from you: look at the buying rate. If you hold Nepali rupees and
            need {c.plural}, it is selling to you: look at the selling rate.
          </p>
          <p className="fx-lead">
            These are reference rates, the same for the whole country for the day. They are not an offer. Banks, money changers and
            remittance companies set their own rates around them and charge fees, so compare the rupees that arrive, not the rate alone.
          </p>
          <SourceLine slug="forex" note="Reference rates, not what any one service pays." />
        </section>

        {cities.length > 0 && (
          <section aria-labelledby="fx-cities-h">
            <h2 id="fx-cities-h" className="t-eyebrow mb-4">For Nepalis in {c.where}</h2>
            <ul className="fx-links">
              {cities.map((city) => (
                <li key={city.slug}>
                  <Link href={`/city/${city.slug}`}>{city.name}</Link>
                  <Link href={`/time/${city.slug}`} className="fx-sub" aria-label={`Time difference between ${city.name} and Nepal`}>time difference</Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <nav aria-labelledby="fx-others-h">
          <h2 id="fx-others-h" className="t-eyebrow mb-4">Other currencies</h2>
          <ul className="fx-links">
            {CURRENCY_PAGES.filter((o) => o.iso3 !== c.iso3).map((o) => (
              <li key={o.iso3}><Link href={`/data/forex/${o.slug}`}>{o.name[0].toUpperCase() + o.name.slice(1)} <span className="fx-sub">{o.iso3}</span></Link></li>
            ))}
            <li><Link href="/data/forex">All rates in one table</Link></li>
          </ul>
        </nav>
      </div>
    </main>
  );
}
