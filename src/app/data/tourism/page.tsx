import type { Metadata } from 'next';
import Link from 'next/link';
import {
  MONTHS, PRELIMINARY_NOTE, SOURCE_ERRORS_NOTE, TOURISM, TOURISM_CHANGES, TOURISM_NOTE, TOURISM_SOURCE_PAGE, NTB_RELEASES,
  busiestMonth, changeWords, countriesIn, latestYear, monthsOf, pctChange, recordBefore, yearOf, yearToDate,
} from '@/lib/tourism';
import { TrendBlock } from '@/components/data/trend-svg';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/data/tourism' },
  title: 'Tourist Arrivals in Nepal by Year, Month and Country',
  description: 'Foreign visitor arrivals in Nepal every year since 1964, every month since 1995 and by nationality, with tourism earnings by fiscal year: the Ministry of Culture, Tourism and Civil Aviation’s figures, as tables, JSON and CSV.',
};

const fmt = (n: number | null | undefined) => (n == null ? '–' : n.toLocaleString('en-US'));

export default function TourismPage() {
  const last = latestYear();
  const prev = yearOf(last.year - 1);
  const record = recordBefore(last.year);
  const ytd = yearToDate();
  const busiest = busiestMonth(last.year);
  const shownYears = [last.year - 1, last.year, ...(ytd && ytd.year > last.year ? [ytd.year] : [])];
  const countries = countriesIn(last.year);
  const before = new Map(countriesIn(last.year - 1).map((c) => [c.country, c.arrivals]));
  const earnings = TOURISM.earnings.slice(-10);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Tourism</div>
        <h1 className="page-hero-title">Visitors to Nepal, <em>year by year.</em></h1>
        <p className="page-hero-sub">
          {fmt(last.total)} foreign visitors arrived in {last.year}
          {prev ? `, ${changeWords(pctChange(prev.total, last.total))} on ${prev.year}` : ''}
          {record && record.total > last.total ? `; the most in one year was ${fmt(record.total)}, in ${record.year}` : record ? `: more than in any year before` : ''}.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12">
        <p className="max-w-3xl rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper-2)] px-4 py-3 text-sm text-[var(--ink-700)]">
          {TOURISM_NOTE}
        </p>

        <section>
          <dl className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-6">
            {([
              [`Arrivals in ${last.year}`, fmt(last.total)],
              ['By air', last.air != null ? `${Math.round((last.air / last.total) * 100)}%` : '–'],
              ['Average stay', last.stayDays != null ? `${last.stayDays.toLocaleString('en-US', { maximumFractionDigits: 1 })} days` : '–'],
              ...(ytd && ytd.year > last.year
                ? [[`${ytd.year}, January to ${MONTHS[ytd.through - 1]}`, `${fmt(ytd.arrivals)}`] as const]
                : busiest ? [[`Busiest month of ${last.year}`, `${MONTHS[busiest.month - 1]}`] as const] : []),
            ] as const).map(([label, value]) => (
              <div key={label} className="border-t border-[var(--ink-900)] pt-3">
                <dt className="t-meta">{label}</dt>
                <dd className="t-display mt-1" style={{ fontSize: 30 }}>{value}</dd>
              </div>
            ))}
          </dl>
          {ytd && ytd.year > last.year && (
            <p className="t-meta mt-3">
              {ytd.year} so far is {changeWords(pctChange(ytd.before, ytd.arrivals))} on the same months of {ytd.year - 1}
              {ytd.final ? '' : ' (preliminary figures)'}.
            </p>
          )}
        </section>

        <section>
          <h2 className="t-display mb-4" style={{ fontSize: 24 }}>Every year since 1964</h2>
          <TrendBlock
            title="Foreign visitor arrivals a year"
            unit=""
            decimals={0}
            neutral
            xLabel="Year"
            thousands
            showChange={false}
            points={TOURISM.yearly.map((y) => ({ label: String(y.year), value: y.total, x: y.year }))}
          />
          <p className="t-meta mt-2">The dip in 2020 and 2021 is the pandemic: {fmt(yearOf(2020)?.total)} arrivals in 2020, {fmt(yearOf(2021)?.total)} in 2021.</p>
        </section>

        <section>
          <h2 className="t-display mb-4" style={{ fontSize: 24 }}>Month by month</h2>
          <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]" role="region" aria-label="Arrivals by month" tabIndex={0}>
            <table className="w-full text-sm" style={{ minWidth: 420, fontVariantNumeric: 'tabular-nums' }}>
              <caption className="sr-only">Foreign visitor arrivals by month</caption>
              <thead>
                <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)]">
                  <th scope="col" className="px-4 py-2 font-medium">Month</th>
                  {shownYears.map((y) => <th key={y} scope="col" className="px-4 py-2 font-medium text-right">{y}</th>)}
                </tr>
              </thead>
              <tbody>
                {MONTHS.map((name, i) => (
                  <tr key={name} className="border-b border-[var(--ink-100)] last:border-0">
                    <th scope="row" className="px-4 py-1.5 font-normal text-left text-[var(--ink-700)]">{name}</th>
                    {shownYears.map((y) => {
                      const m = monthsOf(y).find((x) => x.month === i + 1);
                      return <td key={y} className="px-4 py-1.5 text-right">{m ? `${fmt(m.arrivals)}${m.final ? '' : '*'}` : ''}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shownYears.some((y) => monthsOf(y).some((m) => !m.final)) && <p className="t-meta mt-2">* {PRELIMINARY_NOTE}</p>}
          <p className="t-meta mt-1">Every month since 1995 is in the JSON and the CSV below.</p>
        </section>

        <section>
          <h2 className="t-display mb-4" style={{ fontSize: 24 }}>Where visitors came from in {last.year}</h2>
          <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)] max-w-2xl" role="region" aria-label={`Arrivals by nationality, ${last.year}`} tabIndex={0}>
            <table className="w-full text-sm" style={{ fontVariantNumeric: 'tabular-nums' }}>
              <caption className="sr-only">Arrivals by nationality, {last.year}, with {last.year - 1} beside it</caption>
              <thead>
                <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)]">
                  <th scope="col" className="px-4 py-2 font-medium">Country</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">{last.year}</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">{last.year - 1}</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Share</th>
                </tr>
              </thead>
              <tbody>
                {countries.map((c) => (
                  <tr key={c.country} className="border-b border-[var(--ink-100)] last:border-0">
                    <th scope="row" className="px-4 py-1.5 font-normal text-left">{c.country === 'Others' ? 'All other countries' : c.country}</th>
                    <td className="px-4 py-1.5 text-right">{fmt(c.arrivals)}</td>
                    <td className="px-4 py-1.5 text-right text-[var(--ink-500)]">{fmt(before.get(c.country))}</td>
                    <td className="px-4 py-1.5 text-right text-[var(--ink-500)]">{Math.round((c.arrivals / last.total) * 1000) / 10}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="t-meta mt-2">The eighteen countries the publication lists, largest first; every year since 2014 is in the CSV. {SOURCE_ERRORS_NOTE}</p>
        </section>

        <section>
          <h2 className="t-display mb-4" style={{ fontSize: 24 }}>What tourism earns</h2>
          <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)] max-w-2xl" role="region" aria-label="Tourism earnings by fiscal year" tabIndex={0}>
            <table className="w-full text-sm" style={{ fontVariantNumeric: 'tabular-nums' }}>
              <caption className="sr-only">Gross foreign-exchange earnings from travel, by fiscal year</caption>
              <thead>
                <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)]">
                  <th scope="col" className="px-4 py-2 font-medium">Fiscal year</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Nepali rupees, million</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">US dollars, million</th>
                </tr>
              </thead>
              <tbody>
                {earnings.map((e) => (
                  <tr key={e.fiscalYear} className="border-b border-[var(--ink-100)] last:border-0">
                    <th scope="row" className="px-4 py-1.5 font-normal text-left">{e.fiscalYear} <span className="text-[var(--ink-500)]">({e.fiscalYearAd}){e.partial ? `, ${e.partial}` : ''}</span></th>
                    <td className="px-4 py-1.5 text-right">{e.nprMillion.toLocaleString('en-US', { maximumFractionDigits: 1 })}</td>
                    <td className="px-4 py-1.5 text-right">{e.usdMillion.toLocaleString('en-US', { maximumFractionDigits: 1 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="t-meta mt-2">Nepal Rastra Bank’s figures, converted at its average rate for each year, as the publication gives them. Every year since 2000/01 is in the CSV. For remittances, see <Link href="/data/economy" className="underline underline-offset-4">the economy page</Link>.</p>
        </section>

        <section>
          <SourceLine
            slug="tourism"
            note={`${TOURISM.edition} (yearly, monthly to ${last.year}, nationality, earnings), read from the ministry’s PDF; later months from the Nepal Tourism Board’s releases. ${TOURISM_CHANGES}`}
          />
          <p className="t-meta mt-1">
            <a href={TOURISM_SOURCE_PAGE} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">The publication</a>
            {' · '}
            <a href={NTB_RELEASES} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Nepal Tourism Board</a>
          </p>
        </section>
      </div>
    </main>
  );
}
