import type { Metadata } from 'next';
import Link from 'next/link';
import { GORKHA_BUILT, GORKHA_MAIN, GORKHA_NOTE, GORKHA_QUAKES, byMagnitude, byMonth, largestAfter, nepalTime, within } from '@/lib/gorkha';

export const metadata: Metadata = {
  title: 'The 2015 Gorkha Earthquake and the Year After, in the USGS Catalogue',
  description: 'The magnitude 7.8 Gorkha earthquake of 25 April 2015 and every shock of magnitude 4 and above the USGS catalogue lists in the area over the following year: when, how strong, how many each month.',
  alternates: { canonical: 'https://onnepal.com/data/earthquakes/2015' },
};

const main = GORKHA_QUAKES.find((q) => q.id === GORKHA_MAIN)!;
const may = largestAfter(GORKHA_QUAKES)!;
const strong = GORKHA_QUAKES.filter((q) => q.mag >= 5);
const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const eventUrl = (id: string) => `https://earthquake.usgs.gov/earthquakes/eventpage/${id}`;

export default function Gorkha2015Page() {
  const readOn = new Date(`${GORKHA_BUILT}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Earthquakes · 2015</div>
        <h1 className="page-hero-title">25 April 2015, <em>and the year after.</em></h1>
        <p className="page-hero-sub">
          The magnitude {main.mag.toFixed(1)} Gorkha earthquake struck at {nepalTime(main.timeMs).split(', ')[1]} Nepal time. In the year that followed the USGS catalogue lists {GORKHA_QUAKES.length - 1} more of magnitude 4 and above in the same area.
        </p>
        <p className="mt-4">
          <Link href="/map#map=7.6/27.95/85.4/0/0&o=bigquakes" className="t-meta underline underline-offset-4 text-[var(--accent)]">Magnitude 6 and above since 1900, on the map →</Link>
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12 max-w-4xl">
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['The main shock', `Magnitude ${main.mag.toFixed(1)}`, `${nepalTime(main.timeMs)}${main.place ? `, ${main.place}` : ''}`],
            ['The largest after it', `Magnitude ${may.mag.toFixed(1)}`, nepalTime(may.timeMs)],
            ['In the first day', String(within(GORKHA_QUAKES, 1) - 1), 'listed, of magnitude 4 and above, after the main shock'],
            ['In the first month', String(within(GORKHA_QUAKES, 30) - 1), `of the ${GORKHA_QUAKES.length - 1} listed in the year`],
          ].map(([label, value, note]) => (
            <div key={label} className="rounded-[var(--r-md)] border border-[var(--ink-200)] px-4 py-3">
              <dt className="t-meta">{label}</dt>
              <dd className="mt-1">
                <span className="t-display block" style={{ fontSize: 24 }}>{value}</span>
                <span className="text-sm text-[var(--ink-700)]">{note}</span>
              </dd>
            </div>
          ))}
        </dl>

        <div className="grid gap-10 md:grid-cols-2">
          <section aria-labelledby="g-mag">
            <h2 id="g-mag" className="t-eyebrow mb-3">By magnitude</h2>
            <table className="w-full text-sm">
              <caption className="sr-only">Earthquakes listed, by magnitude</caption>
              <thead><tr><th scope="col" className="sr-only">Magnitude</th><th scope="col" className="sr-only">Earthquakes</th></tr></thead>
              <tbody style={{ fontVariantNumeric: 'tabular-nums' }}>
                {byMagnitude(GORKHA_QUAKES).map((b) => (
                  <tr key={b.from} className="border-b border-[var(--ink-100)]">
                    <th scope="row" className="py-2 text-left font-normal text-[var(--ink-700)]">{b.from} to {b.from}.9</th>
                    <td className="py-2 text-right text-[var(--ink-900)]">{b.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section aria-labelledby="g-month">
            <h2 id="g-month" className="t-eyebrow mb-3">By month</h2>
            <table className="w-full text-sm">
              <caption className="sr-only">Earthquakes listed, by month</caption>
              <thead><tr><th scope="col" className="sr-only">Month</th><th scope="col" className="sr-only">Earthquakes</th></tr></thead>
              <tbody style={{ fontVariantNumeric: 'tabular-nums' }}>
                {byMonth(GORKHA_QUAKES).map((m) => (
                  <tr key={m.month} className="border-b border-[var(--ink-100)]">
                    <th scope="row" className="py-1.5 text-left font-normal text-[var(--ink-700)]">{monthName(m.month)}</th>
                    <td className="py-1.5 text-right text-[var(--ink-900)]">{m.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="t-meta mt-2">April 2015 runs from the main shock; April 2016 to the 25th.</p>
          </section>
        </div>

        <section aria-labelledby="g-strong">
          <h2 id="g-strong" className="t-eyebrow mb-3">The {strong.length} of magnitude 5 and above</h2>
          <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]" role="region" aria-label="Earthquakes of magnitude 5 and above" tabIndex={0}>
            <table className="w-full text-sm" style={{ minWidth: 560 }}>
              <thead>
                <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)]">
                  <th scope="col" className="t-meta font-normal px-3 py-2">When, Nepal time</th>
                  <th scope="col" className="t-meta font-normal px-3 py-2 text-right">Magnitude</th>
                  <th scope="col" className="t-meta font-normal px-3 py-2">Where</th>
                  <th scope="col" className="t-meta font-normal px-3 py-2 text-right">Depth</th>
                </tr>
              </thead>
              <tbody style={{ fontVariantNumeric: 'tabular-nums' }}>
                {strong.map((q) => (
                  <tr key={q.id} className="border-b border-[var(--ink-100)] last:border-0">
                    <th scope="row" className="px-3 py-2 text-left font-normal"><a href={eventUrl(q.id)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 decoration-[var(--ink-300)]">{nepalTime(q.timeMs)}</a></th>
                    <td className="px-3 py-2 text-right font-medium text-[var(--ink-900)]">{q.mag.toFixed(1)}</td>
                    <td className="px-3 py-2 text-[var(--ink-700)]">{q.place ?? `${q.lat.toFixed(2)}°N, ${q.lon.toFixed(2)}°E`}</td>
                    <td className="px-3 py-2 text-right text-[var(--ink-700)]">{q.depthKm == null ? '–' : `${Math.round(q.depthKm)} km`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3 max-w-3xl">
          <p className="t-meta">{GORKHA_NOTE}</p>
          <p className="t-meta">
            Source: <a href="https://earthquake.usgs.gov/earthquakes/search/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">USGS earthquake catalogue</a> · Public domain (US government work) · Read on {readOn}. It holds no figures for deaths or damage, so this page has none.{' '}
            <Link href="/data/earthquakes" className="underline underline-offset-4">Recent earthquakes and the large ones since 1900</Link>
          </p>
        </section>
      </div>
    </main>
  );
}
